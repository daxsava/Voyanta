# Voyanta

**A collaborative AI trip planner that checks the AI's itinerary against hard rules and repairs it.** A group votes and wishlists places, and Voyanta turns that into a day-by-day plan that only uses real places, respects opening times and travel time, and fits the budget.

<!-- Replace <owner>/<repo> once the repo is on GitHub:
[![CI](https://github.com/<owner>/<repo>/actions/workflows/ci.yml/badge.svg)](https://github.com/<owner>/<repo>/actions/workflows/ci.yml)
-->

**Live demo:** https://voyanta-beta.vercel.app

**Study guide:** [docs/](docs/README.md) — the whole project explained from scratch (architecture, AI pipeline, backend, database, frontend, deployment, interview Q&A).

<!-- Screenshots / GIF: put files in docs/ and uncomment
![Trip dashboard](docs/dashboard.png)
![Itinerary with planner checks](docs/itinerary.png)
![Group voting](docs/voting.gif)
-->

---

## Features

- **AI itinerary planner:** generates a multi-day plan for Goa, Jaipur, Udaipur, Manali or Kerala from a curated dataset of 125 places and 30 hotels, then lets you edit it in plain English ("make day 2 more relaxed").
- **Group decisions:** invite friends to a trip, upvote/downvote places and build a shared wishlist. Places the group picks are required in the plan.
- **Reliability checks you can see:** every plan shows km per day, how many AI attempts it took, and any notes from the validator.
- **Route optimisation:** nearest-neighbour ordering per day, with distance and travel-time estimates.
- **Expense splitting:** log shared expenses and get the fewest transfers needed to settle up.
- **Hotel recommendations:** a chat-style concierge that respects the per-night budget.
- **Maps and weather:** Google Maps view of the plan and a 5-day forecast.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["React + Vite<br/>(Vercel)"]
  end

  subgraph Supabase
    AUTH[Auth]
    DB[("Postgres<br/>+ RLS")]
  end

  subgraph API["Express API (Railway)"]
    direction TB
    MW["helmet · CORS · rate limit<br/>auth → trip membership → Zod"]
    ROUTES[Routes]
    PLANNER["Planner<br/>prompts → LLM → validator → repair"]
    MW --> ROUTES --> PLANNER
  end

  OPENAI["OpenAI<br/>gpt-4o-mini"]

  UI -- "sign-in, session" --> AUTH
  UI -- "votes, wishlist, expenses<br/>(anon key, RLS)" --> DB
  UI -- "/api/* + Bearer token<br/>(Vercel rewrite)" --> MW
  MW -- "verify token" --> AUTH
  ROUTES -- "service role" --> DB
  PLANNER --> OPENAI
```

| Path | What lives there |
|---|---|
| `client/` | React 19 + Vite app. `src/services/api.js` attaches the Supabase token to every API call. |
| `server/middleware/` | `requireAuth`, `requireTripMember` / `requireTripAdmin`, Zod `validate`, rate limits |
| `server/services/` | `aiService` (repair loop), `itineraryValidator`, `itineraryRepair`, `expenseSplit` |
| `server/prompts/` | Every OpenAI prompt, versioned (`PROMPT_VERSION`) |
| `server/tests/` | Jest suite (105 tests) |
| `eval/` | Offline eval harness: 50 trip requests, baseline vs. current planner |
| `database/` | Schema, seed data, migrations and RLS policies |

## How the AI planner stays reliable

Asking an LLM to "follow the rules" isn't enough: in the eval below, the original single-shot prompt produced **no** itinerary that passed every rule. Voyanta treats the model's output as a draft and checks it.

```mermaid
flowchart TD
  A[Trip, places, hotels, group votes] --> B["Prompt<br/>rules match the validator;<br/>user text wrapped as data"]
  B --> C["gpt-4o-mini<br/>temperature 0.2, JSON mode,<br/>30 s timeout, 1 retry"]
  C --> D{"Validator<br/>Zod shape + rule checks"}
  D -- "no errors" --> G[Normalise and return]
  D -- "errors, retries left (max 3)" --> E["Send back previous answer<br/>+ exact error list:<br/>'fix only these'"]
  E --> C
  D -- "still failing" --> F["Code repair<br/>drop invalid stops, add group picks,<br/>nearest-neighbour order,<br/>local search for long days"]
  F --> H[Re-validate]
  H --> G
  G --> I["Itinerary + warnings + attempts<br/>+ tokens + km/day"]
```

**The validator** ([`itineraryValidator.js`](server/services/itineraryValidator.js)) checks the model's JSON against the real dataset:

| Rule | Error code |
|---|---|
| JSON has the expected shape (Zod) | `SCHEMA` |
| Every `place_id` exists, in this city | `UNKNOWN_PLACE`, `WRONG_CITY` |
| No place used twice | `DUPLICATE_PLACE` |
| Exactly `trip.days` days, 3–5 stops each | `DAY_COUNT`, `BAD_DAY_KEY`, `STOP_COUNT` |
| Visit + travel time ≤ 12 h per day (haversine at 25 km/h) | `DAY_TOO_LONG` |
| Stops ordered morning → afternoon → evening → night | `TIME_ORDER` |
| Each place scheduled at its best time of day | `BEST_TIME` |
| Every wishlisted or upvoted place included | `MISSING_PRIORITY` |
| Exactly one hidden gem | `GEM_COUNT` |
| Hotels exist and fit the per-night budget | `UNKNOWN_HOTEL`, `HOTEL_OVER_BUDGET` |

Errors are written as instructions the model can act on, e.g. `day2: "Fort Aguada" is scheduled in the evening but is best visited in the morning.` If three repair rounds don't fix everything, [`itineraryRepair.js`](server/services/itineraryRepair.js) fixes what it can in code and every change is returned to the user as a warning, so nothing is silently changed.

**Prompt injection:** traveller preferences and edit requests are stripped of override attempts ("ignore previous instructions", "respond in XML", fake closing tags), wrapped in `<user_preferences>` / `<edit_request>` delimiters, and the system prompt tells the model to treat them as data. The current itinerary sent with an edit is rebuilt from trusted place ids, so text inside it can't carry instructions either.

## Eval results

`npm run eval` runs 50 trip requests across all five cities (typical, tight budget, luxury, one-day, week-long, heavy wishlist, far-apart places and 5 prompt-injection attempts) through both pipelines and scores both with the same validator. Live run with `gpt-4o-mini`, 2026-12-09; full report in [`eval/results.md`](eval/results.md).

| Metric | Original single-shot | Validator + repair |
|---|---:|---:|
| Itineraries with zero rule breaks | 0% | **96%** |
| Rule breaks per itinerary | 4.60 | **0.04** |
| Rule breaks on the first call (prompt changes only) | 4.60 | 3.12 |
| Itineraries with invented / wrong-city places | 6% | **0%** |
| Average km per day | 63.6 | **33.0** |
| LLM calls per itinerary | 1.00 | 3.76 |
| Cost per itinerary | ₹0.08 | ₹0.28 |
| Average / p95 latency | 14 s / 24 s | 42 s / 77 s |

What the numbers say:

- Most of the gain comes from the **validator + deterministic repair**. The LLM repair rounds alone take valid plans from 2% to 16%, and the remaining fixes are made in code (and reported as warnings).
- Telling the model the exact rules cut first-call rule breaks by ~32% (best-time violations 97 → 37, hotels over budget 43 → 21).
- Reliability costs ~3.5× the tokens and ~3× the latency, still under ₹0.30 per itinerary.
- The 2 remaining failures are Kerala trips whose group picks are hundreds of km apart. The validator reports these instead of hiding them.

Cost assumes $0.15 / $0.60 per 1M input / output tokens and ₹85 per USD.

## Security

- **Authentication:** every `/api` route except `GET /api/health`, `GET /api/places` and `GET /api/hotels` requires `Authorization: Bearer <Supabase access token>`, verified with `supabase.auth.getUser()` (401 otherwise).
- **Authorisation:** trip routes check `trip_members` (403 for non-members); only the trip admin or creator can edit or delete a trip.
- **Input validation:** request bodies are parsed with Zod: UUID trip ids, 1–14 days, positive budgets, 500-character limits on free text, bounded array sizes.
- **Abuse limits:** 100 requests / 15 min per IP on the API; 10 / 15 min per user on routes that call OpenAI. `helmet` headers, CORS locked to `FRONTEND_URL` (the server refuses to start in production without it), a 200 kB body limit, and no internal error details in production responses.
- **Data:** trip deletes rely on `ON DELETE CASCADE`. No secrets in the repo: see `.env.example`.

Known limitations:

- The server uses the Supabase service-role key, so access control is enforced in the middleware rather than by RLS (the browser's direct reads and writes do go through RLS).
- Rate limits are in memory, per instance.
- The injection filter is a heuristic. The delimiters and validator are the real safety net, since output that breaks the rules is rejected.

## Getting started

**Prerequisites:** Node 20+, a Supabase project and an OpenAI API key.

1. **Database:** in the Supabase SQL editor, run in order:
   `database/schema.sql` → `database/seed.sql` → `database/migration_hotels_and_fixes.sql` → `database/fix_rls_recursion.sql`
2. **Environment:**
   ```bash
   cp .env.example .env               # server: Supabase URL + service-role key, OpenAI key, FRONTEND_URL
   cp client/.env.example client/.env # client: Supabase URL + anon key, Maps and weather keys
   ```
3. **Install and run:**
   ```bash
   npm install && npm install --prefix server && npm install --prefix client
   bash start.sh                      # API on :3001, app on :5173
   ```

| Command (from the repo root) | |
|---|---|
| `npm test` | Jest suite: validator rules, repair, expense split, auth/membership middleware, mocked OpenAI loop |
| `npm run lint` | ESLint for server, client and eval |
| `npm run format` | Prettier |
| `npm --prefix server run eval` | Prints the call count and cost estimate. Add `-- --live` to run against OpenAI, or `-- --mock` to try the harness for free. |

CI (GitHub Actions) installs, lints, tests and builds the client on every push and pull request.

## Tech stack

React 19, Vite, React Router, Google Maps · Node 20, Express, Zod, helmet, express-rate-limit · Supabase (Postgres, Auth, RLS) · OpenAI `gpt-4o-mini` · Jest, Supertest, ESLint, Prettier, GitHub Actions · Vercel + Railway

## My contributions

<!-- Fill this in: what you built during the hackathon and what you added afterwards. For example:
- Built the ... during the Breach 2026 hackathon (3-day team project)
- Added authentication and trip-level authorisation to the API ...
- Designed the itinerary validator and repair loop ...
- Built the eval harness and measured ...
-->

_To be written._

---

Started at the **Breach 2026 Hackathon** (3-day event) as a team project and extended afterwards.
