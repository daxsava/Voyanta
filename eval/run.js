#!/usr/bin/env node
/**
 * Voyanta itinerary eval.
 *
 * Runs every request in eval/trips.json through two pipelines and compares them:
 *   A. baseline — the original single-shot generator (eval/baseline/originalPlanner.js)
 *   B. current  — validator + LLM repair loop + code fallback (server/services/aiService.js)
 * Both outputs are scored with the same validator.
 *
 * Usage (from server/):
 *   npm run eval                     → prints the call count and cost estimate, calls nothing
 *   npm run eval -- --mock           → runs the harness against a fake LLM (results.mock.md)
 *   npm run eval -- --live           → real OpenAI calls, writes eval/results.md + results.json
 * Options: --limit N  --concurrency N (default 3)  --only baseline|current
 * Pricing env (USD per 1M tokens): EVAL_PRICE_IN (0.15) EVAL_PRICE_OUT (0.60) EVAL_USD_INR (85)
 */
const fs = require("fs");
const path = require("path");
const { createRequire } = require("module");

const ROOT = path.resolve(__dirname, "..");
const serverRequire = createRequire(path.join(ROOT, "server", "package.json"));

// ── Args ─────────────────────────────────────────────
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const MODE = flag("live") ? "live" : flag("mock") ? "mock" : "estimate";
const LIMIT = Number(opt("limit", 0)) || Infinity;
const CONCURRENCY = Math.max(1, Number(opt("concurrency", 3)));
const ONLY = opt("only", null);

serverRequire("dotenv").config({ path: path.join(ROOT, ".env") });
if (MODE !== "live") process.env.OPENAI_KEY = process.env.OPENAI_KEY || "not-used";

const PRICE_IN = Number(process.env.EVAL_PRICE_IN) || 0.15;
const PRICE_OUT = Number(process.env.EVAL_PRICE_OUT) || 0.6;
const USD_INR = Number(process.env.EVAL_USD_INR) || 85;
const costInr = (t) => ((t.prompt * PRICE_IN + t.completion * PRICE_OUT) / 1e6) * USD_INR;

const { loadFixtures } = require("./fixtures");
const baseline = require("./baseline/originalPlanner");
const ai = require(path.join(ROOT, "server/services/aiService"));
const { validateItinerary, buildContext } = require(path.join(ROOT, "server/services/itineraryValidator"));
const cfg = require(path.join(ROOT, "server/config/planner"));

const fixtures = loadFixtures();
const trips = JSON.parse(fs.readFileSync(path.join(__dirname, "trips.json"), "utf8")).slice(0, LIMIT);

// ── Per-trip inputs (mirrors routes/itinerary.js loadPlanningData) ──
function inputFor(trip) {
  const wish = new Set(trip.wishlist);
  const votes = Object.fromEntries(trip.votes.map((v) => [v.place_id, v.score]));
  const places = fixtures.places
    .filter((p) => p.city === trip.city)
    .map((p) => ({
      ...p,
      vote_score: votes[p.id] || 0,
      is_wishlisted: wish.has(p.id),
      priority: wish.has(p.id) || (votes[p.id] || 0) > 0 ? "HIGH" : "NORMAL",
    }));
  const hotels = fixtures.hotels.filter((h) => h.city === trip.city).sort((a, b) => b.rating - a.rating);
  return {
    city: trip.city,
    days: trip.days,
    places,
    hotels,
    preferences: trip.preferences || undefined,
    budget: trip.budget || undefined,
    allPlaceCities: fixtures.allPlaceCities,
  };
}

// Same rules the current pipeline enforces on generation.
const contextFor = (input) =>
  buildContext({ ...input, requireOneGem: true, requirePriority: true });

const INVENTED = new Set(["UNKNOWN_PLACE", "WRONG_CITY"]);
const countCodes = (codes) => codes.reduce((m, c) => ((m[c] = (m[c] || 0) + 1), m), {});
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (n, d) => (d ? (100 * n) / d : 0);
const p95 = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * 0.95))] : 0);

function score(output, ctx) {
  const v = validateItinerary(output, ctx);
  const codes = v.errors.map((e) => e.code);
  const kms = Object.values(v.stats.km_per_day);
  return {
    codes,
    messages: v.errors.map((e) => e.message),
    valid: v.ok,
    invented: codes.filter((c) => INVENTED.has(c)).length,
    avgKm: kms.length ? avg(kms) : null,
  };
}

// ── Pipelines ────────────────────────────────────────
async function runBaseline(client, trip) {
  const input = inputFor(trip);
  const t0 = Date.now();
  try {
    const { output, usage } = await baseline.generateItinerary(client, input);
    const s = score(output, contextFor(input));
    const tokens = { prompt: usage.prompt_tokens || 0, completion: usage.completion_tokens || 0 };
    return { id: trip.id, scenario: trip.scenario, ms: Date.now() - t0, calls: 1, tokens, ...s, firstCodes: s.codes };
  } catch (err) {
    return { id: trip.id, scenario: trip.scenario, ms: Date.now() - t0, error: err.message };
  }
}

async function runCurrent(client, trip) {
  const input = inputFor(trip);
  const t0 = Date.now();
  try {
    ai.setOpenAIClient(client);
    const r = await ai.generateItinerary(input, { diagnostics: true });
    const s = score({ itinerary: r.itinerary, hotel_recommendations: r.hotel_recommendations }, contextFor(input));
    const hist = r.diagnostics.errors_per_attempt;
    return {
      id: trip.id,
      scenario: trip.scenario,
      ms: Date.now() - t0,
      calls: r.attempts,
      tokens: { prompt: r.tokens_used.prompt, completion: r.tokens_used.completion },
      ...s,
      firstCodes: hist[0] || [],
      errorsPerAttempt: hist,
      validByLlm: hist.some((h) => h.length === 0),
      fixedInCode: r.diagnostics.fixed_in_code,
      warnings: r.warnings.length,
    };
  } catch (err) {
    return { id: trip.id, scenario: trip.scenario, ms: Date.now() - t0, error: err.message };
  }
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
        done++;
        process.stdout.write(`\r  ${done}/${items.length}`);
      }
    })
  );
  process.stdout.write("\n");
  return out;
}

// ── Summaries ────────────────────────────────────────
function summarise(rows) {
  const ok = rows.filter((r) => !r.error);
  const tokens = ok.map((r) => r.tokens.prompt + r.tokens.completion);
  return {
    n: rows.length,
    failed: rows.length - ok.length,
    validPct: pct(ok.filter((r) => r.valid).length, rows.length),
    firstTryPct: pct(ok.filter((r) => r.firstCodes.length === 0).length, rows.length),
    validByLlmPct: pct(ok.filter((r) => r.validByLlm ?? r.valid).length, rows.length),
    inventedItinPct: pct(ok.filter((r) => r.invented > 0).length, rows.length),
    inventedAvg: avg(ok.map((r) => r.invented)),
    firstInventedAvg: avg(ok.map((r) => r.firstCodes.filter((c) => INVENTED.has(c)).length)),
    breaksAvg: avg(ok.map((r) => r.codes.length)),
    firstBreaksAvg: avg(ok.map((r) => r.firstCodes.length)),
    kmAvg: avg(ok.map((r) => r.avgKm).filter((x) => x != null)),
    callsAvg: avg(ok.map((r) => r.calls)),
    tokensAvg: avg(tokens),
    costAvg: avg(ok.map((r) => costInr(r.tokens))),
    costTotal: ok.reduce((s, r) => s + costInr(r.tokens), 0),
    secAvg: avg(ok.map((r) => r.ms)) / 1000,
    secP95: p95(ok.map((r) => r.ms)) / 1000,
    finalCodes: countCodes(ok.flatMap((r) => r.codes)),
    firstCodes: countCodes(ok.flatMap((r) => r.firstCodes)),
  };
}

const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : "–");
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : "–");

function renderMarkdown(A, B, rowsA, rowsB, meta) {
  const L = [];
  L.push("# Itinerary planner eval\n");
  if (meta.mode === "mock") {
    L.push("> **MOCK RUN: these numbers come from a fake LLM and are NOT real results.** Run `npm run eval -- --live` for real numbers.\n");
  }
  L.push(
    `${meta.n} trip requests across Goa, Jaipur, Udaipur, Manali and Kerala (\`eval/trips.json\`), model \`gpt-4o-mini\`, run ${meta.date}. ` +
      `Both pipelines get the same places, hotels, budget, preferences and group votes, and are scored by the same validator ` +
      `(\`server/services/itineraryValidator.js\`).\n`
  );
  L.push("- **Baseline:** the original single-shot prompt (temperature 0.7, 1 call, no checks).");
  L.push(`- **Validator + repair:** stricter prompt (temperature 0.2), validator, up to ${cfg.MAX_REPAIR_ATTEMPTS} LLM repair rounds, then deterministic code repair.\n`);

  L.push("## Results\n");
  L.push("| Metric | Baseline | Validator + repair |");
  L.push("|---|---:|---:|");
  const row = (label, a, b) => L.push(`| ${label} | ${a} | ${b} |`);
  row("Itineraries with **zero** rule breaks", `${f1(A.validPct)}%`, `${f1(B.validPct)}%`);
  row("…valid from the LLM alone (before code repair)", `${f1(A.validPct)}%`, `${f1(B.validByLlmPct)}%`);
  row("…valid on the first LLM call", `${f1(A.firstTryPct)}%`, `${f1(B.firstTryPct)}%`);
  row("Itineraries containing invented / wrong-city places", `${f1(A.inventedItinPct)}%`, `${f1(B.inventedItinPct)}%`);
  row("Invented places per itinerary (first call)", f2(A.firstInventedAvg), f2(B.firstInventedAvg));
  row("Rule breaks per itinerary (returned to user)", f2(A.breaksAvg), f2(B.breaksAvg));
  row("Rule breaks per itinerary (first call)", f2(A.firstBreaksAvg), f2(B.firstBreaksAvg));
  row("Average km per day (stop to stop)", f1(A.kmAvg), f1(B.kmAvg));
  row("Average LLM calls per itinerary", f2(A.callsAvg), f2(B.callsAvg));
  row("Average tokens per itinerary", Math.round(A.tokensAvg), Math.round(B.tokensAvg));
  row("Average cost per itinerary (₹)", f2(A.costAvg), f2(B.costAvg));
  row("Average time per itinerary (s)", f1(A.secAvg), f1(B.secAvg));
  row("p95 time per itinerary (s)", f1(A.secP95), f1(B.secP95));
  row("Requests that errored", A.failed, B.failed);
  L.push("");

  const codes = [...new Set([...Object.keys(A.finalCodes), ...Object.keys(B.firstCodes), ...Object.keys(B.finalCodes)])].sort();
  if (codes.length) {
    L.push("## Rule breaks by type (total across all itineraries)\n");
    L.push("| Rule | Baseline | Validator + repair, first call | Validator + repair, returned |");
    L.push("|---|---:|---:|---:|");
    codes.forEach((c) => L.push(`| \`${c}\` | ${A.finalCodes[c] || 0} | ${B.firstCodes[c] || 0} | ${B.finalCodes[c] || 0} |`));
    L.push("");
  }

  const scen = [...new Set(rowsA.concat(rowsB).map((r) => r.scenario))];
  L.push("## Zero-error rate by scenario\n");
  L.push("| Scenario | Trips | Baseline | Validator + repair (LLM only) | Validator + repair (returned) |");
  L.push("|---|---:|---:|---:|---:|");
  for (const s of scen) {
    const a = rowsA.filter((r) => r.scenario === s);
    const b = rowsB.filter((r) => r.scenario === s);
    const n = Math.max(a.length, b.length);
    L.push(
      `| ${s} | ${n} | ${f1(pct(a.filter((r) => r.valid).length, a.length))}% | ${f1(pct(b.filter((r) => r.validByLlm).length, b.length))}% | ${f1(pct(b.filter((r) => r.valid).length, b.length))}% |`
    );
  }
  L.push("");
  L.push("## Notes\n");
  L.push(`- Cost uses $${PRICE_IN}/1M input and $${PRICE_OUT}/1M output tokens at ₹${USD_INR}/USD (override with \`EVAL_PRICE_IN\`, \`EVAL_PRICE_OUT\`, \`EVAL_USD_INR\`).`);
  L.push(`- Travel time is estimated from straight-line (haversine) distance at ${cfg.TRAVEL_SPEED_KMH} km/h.`);
  L.push("- The baseline is given the trip budget so the hotel-budget rule is measured fairly (the original app did not send it).");
  L.push("- Scenarios include 5 prompt-injection attempts in the preferences field.");
  L.push(`- Total eval cost: ₹${f2(A.costTotal + B.costTotal)} (${meta.calls} LLM calls).`);
  return L.join("\n") + "\n";
}

// ── Fake LLMs ────────────────────────────────────────
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** Imperfect planner for --mock: picks listed ids with some mistakes; fewer mistakes on repair rounds. */
function mockClient(seed = 42) {
  const rand = rng(seed);
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    chat: {
      completions: {
        create: async ({ messages }) => {
          calls++;
          const prompt = messages.find((m) => m.role === "user").content;
          const isRepair = messages.length > 2;
          const days = Number(prompt.match(/Create a (\d+)-day/)?.[1] || 3);
          const ids = [...prompt.matchAll(/\(id:(\d+), [a-z]+/g)].map((m) => Number(m[1]));
          const times = ["morning", "afternoon", "evening", "night"];
          const errRate = isRepair ? 0.04 : 0.15;
          const pool = [...ids].sort(() => rand() - 0.5);
          const itinerary = {};
          for (let d = 1; d <= days; d++) {
            itinerary[`day${d}`] = Array.from({ length: 3 + Math.floor(rand() * 2) }, () => ({
              place: "Somewhere",
              place_id: rand() < errRate ? 9000 + Math.floor(rand() * 100) : pool.pop() ?? ids[0],
              time_of_day: times[Math.floor(rand() * 4)],
              duration_hours: 2,
            }));
          }
          const hotelIds = [...prompt.matchAll(/^- .*\(id:(\d+)\) \| Area/gm)].map((m) => Number(m[1]));
          const out = { itinerary, hotel_recommendations: hotelIds.slice(0, 3).map((id) => ({ hotel_id: id })), reasoning: "mock" };
          const text = JSON.stringify(out);
          await new Promise((r) => setTimeout(r, 5));
          return {
            choices: [{ message: { content: text } }],
            usage: { prompt_tokens: Math.round(prompt.length / 4), completion_tokens: Math.round(text.length / 4), total_tokens: 0 },
          };
        },
      },
    },
  };
}

/** Records the first request of each pipeline (for the cost estimate) and then stops it. */
function capturingClient(store) {
  return {
    chat: {
      completions: {
        create: async ({ messages, max_completion_tokens: maxOut }) => {
          store.push({ chars: messages.reduce((s, m) => s + m.content.length, 0), maxOut });
          throw new Error("captured");
        },
      },
    },
  };
}

// ── Main ─────────────────────────────────────────────
async function estimate() {
  const capA = [];
  const capB = [];
  for (const t of trips) {
    await runBaseline(capturingClient(capA), t);
    await runCurrent(capturingClient(capB), t);
  }
  const outTok = (t) => t.days * 4 * 45 + 250; // ~45 tokens per stop + hotels/reasoning
  const inA = capA.reduce((s, c) => s + c.chars / 4, 0);
  const inB = capB.reduce((s, c) => s + c.chars / 4, 0);
  const out = trips.reduce((s, t) => s + outTok(t), 0);
  const usd = (inTok, outTok_) => (inTok * PRICE_IN + outTok_ * PRICE_OUT) / 1e6;
  // Repair rounds resend the prompt + previous answer + error list.
  const repairIn = inB + out + trips.length * 300;
  const maxCalls = trips.length * (1 + cfg.MAX_REPAIR_ATTEMPTS);
  const lo = usd(inA, out) + usd(inB, out);
  const hi = usd(inA, out) + usd(inB + repairIn * cfg.MAX_REPAIR_ATTEMPTS, out * (1 + cfg.MAX_REPAIR_ATTEMPTS));

  console.log(`
Voyanta eval: cost estimate (nothing was sent to OpenAI)

Trips:                 ${trips.length}
Baseline calls:        ${trips.length}  (1 per trip)
Validator+repair calls ${trips.length} to ${maxCalls}  (1 + up to ${cfg.MAX_REPAIR_ATTEMPTS} repairs per trip)
Total LLM calls:       ${trips.length * 2} to ${trips.length + maxCalls}

Input tokens (approx): baseline ${Math.round(inA).toLocaleString()}, current first calls ${Math.round(inB).toLocaleString()}
Output tokens (approx): ${out.toLocaleString()} per pipeline per round

Estimated cost:        ₹${(lo * USD_INR).toFixed(2)} – ₹${(hi * USD_INR).toFixed(2)}  ($${lo.toFixed(3)} – $${hi.toFixed(3)})
Pricing assumption:    gpt-4o-mini $${PRICE_IN}/1M in, $${PRICE_OUT}/1M out, ₹${USD_INR}/USD

Run for real:          npm run eval -- --live
Try the harness free:  npm run eval -- --mock
`);
}

async function main() {
  if (MODE === "estimate") return estimate();
  if (MODE === "live" && (!process.env.OPENAI_KEY || process.env.OPENAI_KEY === "not-used")) {
    console.error("OPENAI_KEY is not set (looked in the root .env).");
    process.exit(1);
  }

  let client;
  if (MODE === "live") {
    const OpenAI = serverRequire("openai");
    client = new OpenAI({ apiKey: process.env.OPENAI_KEY, timeout: 30_000, maxRetries: 1 });
  } else {
    client = mockClient();
  }

  const date = new Date().toISOString().slice(0, 10);
  console.log(`Running ${trips.length} trips (${MODE}), concurrency ${CONCURRENCY}`);

  const rowsA = ONLY === "current" ? [] : (console.log("Baseline:"), await pool(trips, CONCURRENCY, (t) => runBaseline(client, t)));
  const rowsB = ONLY === "baseline" ? [] : (console.log("Validator + repair:"), await pool(trips, CONCURRENCY, (t) => runCurrent(client, t)));

  const A = summarise(rowsA);
  const B = summarise(rowsB);
  const calls = [...rowsA, ...rowsB].reduce((s, r) => s + (r.calls || 0), 0);
  const md = renderMarkdown(A, B, rowsA, rowsB, { mode: MODE, n: trips.length, date, calls });

  const suffix = MODE === "mock" ? ".mock" : "";
  fs.writeFileSync(path.join(__dirname, `results${suffix}.md`), md);
  fs.writeFileSync(
    path.join(__dirname, `results${suffix}.json`),
    JSON.stringify({ mode: MODE, date, summary: { baseline: A, current: B }, baseline: rowsA, current: rowsB }, null, 2)
  );
  console.log(md);
  console.log(`Wrote eval/results${suffix}.md and eval/results${suffix}.json`);
  const errs = [...rowsA, ...rowsB].filter((r) => r.error);
  if (errs.length) console.log("Errors:", errs.slice(0, 5).map((r) => `${r.id}: ${r.error}`).join("\n"));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
