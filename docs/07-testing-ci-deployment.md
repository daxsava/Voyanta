# 07 · Testing, CI, deployment and running locally

## 1. Tests — 105 tests, Jest + Supertest

Run: `npm test` (from the repo root) → runs `jest` in `server/`. Takes a few seconds; no network,
no database, no OpenAI.

| File                         | Tests | What it covers                                                                                                                                                                                                                    |
| ---------------------------- | ----: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `itineraryValidator.test.js` |    28 | Every rule: schema, unknown / wrong-city / duplicate places, day count, stop count, time order, best time, 12-hour limit, priorities, hidden gems, hotels and budget                                                              |
| `middleware.test.js`         |    24 | `requireAuth` (missing header, bad scheme, rejected token, Supabase throwing → 401 not 500), `requireTripMember/Admin` (403 / 404 / 400), and full requests through the Express app with Supertest                                |
| `expenseSplit.test.js`       |    20 | Equal split, rounding, settlements ≤ members − 1, people who paid nothing, empty trips                                                                                                                                            |
| `itineraryRepair.test.js`    |    18 | Nearest-neighbour ordering, day ordering, every repair step, normalisation                                                                                                                                                        |
| `aiService.test.js`          |    10 | The repair loop with a **fake OpenAI client**: stops on success, sends previous answer + exact errors back, max 1 + 3 calls then code repair, bad JSON retried, temperature 0.2 + JSON mode, injection text dropped and delimited |
| `promptGuard.test.js`        |     4 | Injection patterns removed, structure characters stripped, length cap                                                                                                                                                             |

### How external services are faked

- **OpenAI** — `aiService.setOpenAIClient(fake)` swaps the client; the fake returns scripted replies
  and records what was sent, so tests can assert on prompts and temperatures.
- **Supabase** — `tests/helpers/fakeSupabase.js` is a tiny in-memory imitation of the query builder
  (`select().eq().in()…`) with tables as arrays. Middleware tests run against it.
- **City data** — `tests/helpers/testCity.js` builds a small fake city with known coordinates so distances are predictable.

> Interview line: _"Because the validator, repair and expense logic are pure functions, I could test
> them thoroughly without any network. For the parts that talk to OpenAI and Supabase I injected fakes."_
> This is **dependency injection** in practice.

## 2. Evaluation harness — testing the _AI_, not just the code

Unit tests prove the code does what it says. The eval proves the **AI pipeline produces better plans**.
See [03-ai-pipeline.md §8](03-ai-pipeline.md#8-the-evaluation-eval).

```bash
npm --prefix server run eval            # prints planned call count + cost, calls nothing
npm --prefix server run eval -- --mock  # whole harness against a fake LLM (free)
npm --prefix server run eval -- --live  # real OpenAI calls → eval/results.md + results.json
```

Options: `--limit N`, `--concurrency N` (default 3), `--only baseline|current`.
The default mode deliberately **spends nothing** — you have to opt in to cost.

## 3. Code quality and CI

- **ESLint** (flat config, `eslint.config.js`) — `npm run lint` for server, client and eval.
- **Prettier** — `npm run format` / `npm run format:check`.
- **GitHub Actions** (`.github/workflows/ci.yml`) on every push and pull request:
  1. `npm ci` for root, server and client (cached)
  2. `npm run lint`
  3. `npm test`
  4. `npm run build --prefix client`

A red CI run blocks broken code from being merged unnoticed.

## 4. Deployment — Vercel

One Vercel project serves **both** the React site and the Express API on one domain.

`vercel.json`:

```json
{
  "installCommand": "npm install --prefix client --include=dev && npm install --prefix server --omit=dev",
  "buildCommand": "npm run build --prefix client",
  "outputDirectory": "client/dist",
  "functions": { "api/index.js": { "maxDuration": 60 } },
  "rewrites": [
    { "source": "/api/(.*)", "destination": "/api/index" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

What each line does:

- **install** — client needs dev dependencies (Vite) to build; server only needs runtime ones.
  `--include=dev` is needed because `NODE_ENV=production` would otherwise skip Vite (this broke the first deploy).
- **build / output** — Vite builds static files into `client/dist`, served from Vercel's CDN.
- **functions** — `api/index.js` (the Express app) becomes a serverless function; 60 s max because an
  itinerary with repairs can take ~40–77 s at p95.
- **rewrites** — `/api/anything` → the function (Express still sees the original path);
  every other path → `index.html` so React Router can handle deep links like `/trip/123/explore`.

`.vercelignore` keeps `.env` files, tests, eval and SQL out of the upload. Secrets are set as
**Vercel environment variables** instead.

### Serverless trade-offs to know

| Pro                                                  | Con                                                                                                       |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| No server to run or patch; scales to zero; free tier | **Cold starts** — first request after idle is slower                                                      |
| Same domain as the site → no CORS                    | **In-memory rate limiter resets** per instance; a shared store (Redis / Upstash) would make limits global |
| Deploy = upload                                      | Long AI calls must fit inside `maxDuration`                                                               |

### Environment variables in production

Server: `SUPABASE_URL`, `SUPABASE_KEY`, `OPENAI_KEY`, `NODE_ENV=production`,
`FRONTEND_URL=https://voyanta-beta.vercel.app`, `TRUST_PROXY_HOPS=1`.
Client (build time): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_OPENWEATHER_API_KEY`.

### External settings that must match the domain

- **Supabase → Auth → URL Configuration:** Site URL + Redirect URLs include the Vercel domain.
- **Google Cloud → OAuth client:** authorised JavaScript origin = the Vercel domain; redirect URI = the Supabase callback.
- **Google Cloud → Maps key:** HTTP referrer restriction includes the Vercel domain; billing enabled
  (without billing the map shows "For development purposes only" and Street View doesn't work).

## 5. Running locally

```bash
# 1. install
npm install && npm install --prefix server && npm install --prefix client

# 2. env files
cp .env.example .env                 # SUPABASE_URL, SUPABASE_KEY, OPENAI_KEY …
cp client/.env.example client/.env   # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, maps + weather keys

# 3. database (once, in Supabase SQL editor, in order)
#    database/schema.sql → seed.sql → migration_hotels_and_fixes.sql → fix_rls_recursion.sql

# 4. run both servers
./start.sh                           # API on :3001, web on :5173
```

Then open http://localhost:5173.

## 6. Debugging war stories (useful for "tell me about a bug you fixed")

| Symptom                                       | Root cause                                                                                       | Fix                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| Google sign-in sent users to `localhost:3000` | Supabase's Site URL was still the default, and the live domain wasn't in the redirect allow-list | Read Supabase auth logs, set Site URL + Redirect URLs  |
| `redirect_uri_mismatch` from Google           | OAuth client didn't list the Supabase callback URL                                               | Added `https://<project>.supabase.co/auth/v1/callback` |
| API returned 404 for my own trip              | No service-role key → server queried with the anon key and RLS hid everything                    | Per-request client with the user's token (`req.db`)    |
| "infinite recursion detected in policy"       | `trip_members` policy queried `trip_members`                                                     | `SECURITY DEFINER` function `get_my_trip_ids()`        |
| Map dark with watermarks, pegman dead         | `BillingNotEnabledMapError` on the Maps key                                                      | Enabled billing / new key                              |
| First Vercel build: `vite: command not found` | `NODE_ENV=production` made npm skip dev dependencies                                             | `--include=dev` for the client install                 |
