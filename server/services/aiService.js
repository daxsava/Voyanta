const OpenAI = require("openai");
const cfg = require("../config/planner");
const { validateItinerary, buildContext } = require("./itineraryValidator");
const { repairItinerary, normalizeItinerary } = require("./itineraryRepair");
const { sanitizeUserText } = require("../utils/promptGuard");
const prompts = require("../prompts");

if (!process.env.OPENAI_KEY) {
  console.error("OPENAI_KEY is not set. AI features will not work.");
}

const MODEL = "gpt-4o-mini";
const GENERATION_TEMPERATURE = 0.2;

// 30 s timeout per request; the SDK retries once on network errors, timeouts, 429 and 5xx.
let openai = new OpenAI({ apiKey: process.env.OPENAI_KEY || "missing-key", timeout: 30_000, maxRetries: 1 });

/** Swap the OpenAI client (tests / eval harness). */
function setOpenAIClient(client) {
  openai = client;
}

/**
 * Safely parse JSON from a model response — handles markdown fences and surrounding text.
 */
function safeParseJSON(text, context = "") {
  const cleaned = String(text || "").replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch (firstErr) {
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[0]);
      } catch {
        // fall through
      }
    }
    throw new Error(`AI returned invalid JSON (${context}): ${firstErr.message}`);
  }
}

async function callModel(messages, { temperature = GENERATION_TEMPERATURE, maxTokens = 4000 } = {}) {
  const response = await openai.chat.completions.create({
    model: MODEL,
    messages,
    temperature,
    max_completion_tokens: maxTokens,
    response_format: { type: "json_object" },
  });
  return {
    text: (response.choices?.[0]?.message?.content || "").trim(),
    usage: response.usage || {},
  };
}

// ── Prompt inputs (text lives in server/prompts/) ────
function buildGenerateMessages({ city, places, hotels, preferences }, ctx) {
  const prefs = preferences ? sanitizeUserText(preferences) : { text: "", removed: false };
  return {
    messages: prompts.generateItineraryPrompt({ city, places, hotels, preferencesText: prefs.text, ctx }),
    inputSanitized: prefs.removed,
  };
}

function buildEditMessages({ city, places, currentItinerary, editInstruction }, ctx) {
  const instr = sanitizeUserText(editInstruction);

  // Rebuild the current plan from trusted ids so client-supplied text can't smuggle instructions.
  const current = {};
  for (const [day, stops] of Object.entries(currentItinerary || {})) {
    current[day] = (stops || [])
      .map((s) => {
        const p = ctx.placesById.get(Number(s.place_id));
        if (!p) return null;
        return {
          place: p.name,
          place_id: p.id,
          time_of_day: s.time_of_day,
          notes: sanitizeUserText(s.notes || "", 200).text,
        };
      })
      .filter(Boolean);
  }

  return {
    messages: prompts.editItineraryPrompt({ city, places, currentItinerary: current, instructionText: instr.text, ctx }),
    inputSanitized: instr.removed,
  };
}

// ── Validate + repair loop ───────────────────────────
function parseOutput(text, context) {
  const parsed = safeParseJSON(text, context);
  // The edit model sometimes returns the bare itinerary without the wrapper.
  if (parsed && typeof parsed === "object" && !parsed.itinerary && Object.keys(parsed).some((k) => /^day/i.test(k))) {
    return { itinerary: parsed };
  }
  return parsed;
}

/**
 * Calls the model, validates, and feeds exact errors back for up to `maxRepairs` retries.
 * Falls back to code-side repair. Returns the final output plus quality metrics.
 */
async function planWithRepair(baseMessages, ctx, { repair = true, maxRepairs = cfg.MAX_REPAIR_ATTEMPTS, label }) {
  const tokens = { prompt: 0, completion: 0, total: 0 };
  const errorHistory = [];
  let attempts = 0;
  let best = null;
  let messages = baseMessages;
  const maxCalls = repair ? 1 + maxRepairs : 1;

  while (attempts < maxCalls) {
    const { text, usage } = await callModel(messages);
    attempts++;
    tokens.prompt += usage.prompt_tokens || 0;
    tokens.completion += usage.completion_tokens || 0;
    tokens.total += usage.total_tokens || 0;

    let output = null;
    let errors;
    try {
      output = parseOutput(text, label);
      errors = validateItinerary(output, ctx).errors;
    } catch (err) {
      errors = [{ code: "INVALID_JSON", message: `The reply was not valid JSON (${err.message}).` }];
    }
    errorHistory.push(errors.map((e) => e.code));

    if (output && (!best || errors.length < best.errors.length)) best = { output, errors };
    if (errors.length === 0) break;

    messages = [...baseMessages, { role: "assistant", content: text }, { role: "user", content: prompts.repairPrompt(errors) }];
  }

  if (!best) throw new Error(`AI did not return valid JSON after ${attempts} attempt(s)`);

  let output;
  let warnings = [];
  let finalErrors = best.errors;
  if (best.errors.length === 0) {
    output = normalizeItinerary(best.output, ctx);
  } else if (repair) {
    const fixed = repairItinerary(best.output, ctx);
    finalErrors = validateItinerary(fixed.output, ctx).errors;
    output = normalizeItinerary(fixed.output, ctx);
    warnings = [...fixed.fixes, ...finalErrors.map((e) => e.message)];
  } else {
    output = best.output; // single-shot mode: return as-is (used by the eval baseline)
  }

  const { stats } = validateItinerary(output, ctx);
  return {
    output,
    warnings,
    attempts,
    tokens_used: tokens,
    km_per_day: stats.km_per_day,
    diagnostics: {
      errors_per_attempt: errorHistory,
      final_errors: finalErrors,
      fixed_in_code: repair && best.errors.length > 0,
    },
  };
}

// ── Public API ───────────────────────────────────────
/**
 * @param {object} input  { city, days, places, preferences, hotelLocation, hotels, budget, allPlaceCities }
 * @param {object} [opts] { repair: boolean (default true), diagnostics: boolean }
 */
async function generateItinerary(input, opts = {}) {
  const { city, days, places, preferences, hotelLocation, hotels = [], budget, allPlaceCities } = input;
  const ctx = buildContext({ days, budget, places, allPlaceCities, hotels, hotelLocation, requireOneGem: true, requirePriority: true });
  const { messages, inputSanitized } = buildGenerateMessages({ city, places, hotels, preferences }, ctx);

  const r = await planWithRepair(messages, ctx, { repair: opts.repair !== false, label: "generateItinerary" });
  return shapeResult(r, inputSanitized, "preferences", opts);
}

async function editItinerary(input, opts = {}) {
  const { city, days, currentItinerary, editInstruction, places, allPlaceCities, hotelLocation } = input;
  const ctx = buildContext({ days, places, allPlaceCities, hotelLocation, requireOneGem: false, requirePriority: true });
  const { messages, inputSanitized } = buildEditMessages({ city, places, currentItinerary, editInstruction }, ctx);

  const r = await planWithRepair(messages, ctx, { repair: opts.repair !== false, label: "editItinerary" });
  return shapeResult(r, inputSanitized, "edit request", opts);
}

function shapeResult(r, inputSanitized, what, opts) {
  const warnings = [...r.warnings];
  if (inputSanitized) warnings.unshift(`Part of your ${what} looked like instructions to the AI and was ignored.`);
  return {
    itinerary: r.output.itinerary,
    ...(r.output.hotel_recommendations ? { hotel_recommendations: r.output.hotel_recommendations } : {}),
    reasoning: typeof r.output.reasoning === "string" ? r.output.reasoning : "",
    warnings,
    attempts: r.attempts,
    tokens_used: r.tokens_used,
    km_per_day: r.km_per_day,
    ...(opts.diagnostics ? { diagnostics: r.diagnostics } : {}),
  };
}

// ── Recommend Hotels (Chat-based) ────────────────────
async function recommendHotels({ city, hotels, userMessage, budget, days }) {
  const request = sanitizeUserText(userMessage);
  const messages = prompts.recommendHotelsPrompt({ city, hotels, requestText: request.text, budget, days });
  const { text } = await callModel(messages, { temperature: 0.7, maxTokens: 1500 });
  return safeParseJSON(text, "recommendHotels");
}

module.exports = { generateItinerary, editItinerary, recommendHotels, setOpenAIClient, safeParseJSON, PROMPT_VERSION: prompts.PROMPT_VERSION };
