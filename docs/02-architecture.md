# 02 · Architecture — how the pieces fit together

## The big picture

```mermaid
flowchart LR
  subgraph Browser
    UI["React app<br/>(Vite build)"]
  end

  subgraph Vercel["Vercel (one domain: voyanta-beta.vercel.app)"]
    CDN["Static files<br/>client/dist"]
    FN["Serverless function<br/>api/index.js → Express app"]
  end

  subgraph Supabase
    AUTH["Auth<br/>(email + Google)"]
    DB[("PostgreSQL<br/>+ Row Level Security")]
  end

  OPENAI["OpenAI<br/>gpt-4o-mini"]
  GMAPS["Google Maps"]
  WEATHER["OpenWeather"]

  UI -- "page load" --> CDN
  UI -- "/api/* + Bearer token" --> FN
  UI -- "simple reads/writes<br/>(supabase-js, user's token)" --> DB
  UI -- "sign in" --> AUTH
  FN -- "verify token" --> AUTH
  FN -- "queries as the user" --> DB
  FN -- "AI calls" --> OPENAI
  UI --> GMAPS
  UI --> WEATHER
```

### Two ways the browser reaches data — and why

| Path                                            | Used for                                                                                                                                     | Why                                                                                                                                      |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Browser → Supabase directly** (supabase-js)   | Simple CRUD: create trip, join trip, add to wishlist, cast vote, add expense, save itinerary                                                 | Fast to build, no server code. **Safe because of Row Level Security**: Postgres itself refuses rows the user isn't allowed to see/write. |
| **Browser → our Express API → Supabase/OpenAI** | Anything with secrets or logic: AI itinerary, AI hotels, vote tallies with names, expense settlement, route optimisation, trip update/delete | The OpenAI key must never reach the browser; logic like the validator must run where users can't tamper with it.                         |

> Interview line: _"Simple data access goes straight to Supabase and is protected by RLS in the
> database; anything that needs a secret key or trusted logic goes through the Express API."_

## The life of one request — "Generate itinerary"

This is the most important flow in the app. Follow it end to end:

```mermaid
sequenceDiagram
  participant U as Browser (ItineraryPage)
  participant E as Express (server.js)
  participant S as Supabase
  participant O as OpenAI

  U->>U: api.js interceptor adds "Authorization: Bearer <JWT>"
  U->>E: POST /api/itinerary/generate { trip_id, preferences }
  E->>E: helmet, CORS, JSON body limit (200kb)
  E->>E: apiLimiter (100 req / 15 min per IP)
  E->>S: requireAuth → auth.getUser(token)
  S-->>E: user { id, email }  → req.user, req.db
  E->>E: aiLimiter (10 AI req / 15 min per user)
  E->>E: validate(schema) — Zod checks body
  E->>S: requireTripMember — is user in trip_members?
  E->>S: loadPlanningData — trip, places, votes, wishlist, hotels
  E->>E: buildContext — lookup maps, priority ids, budget/night
  loop up to 4 calls (1 + 3 repairs)
    E->>O: chat.completions (JSON mode, temp 0.2)
    O-->>E: JSON itinerary
    E->>E: validateItinerary → list of errors
    Note over E: 0 errors → stop. Else send errors back to the model.
  end
  E->>E: repairItinerary (code) if still broken, normalizeItinerary
  E-->>U: { itinerary, hotel_recommendations, warnings, km_per_day, attempts, tokens_used }
  U->>S: save itinerary rows (supabase-js, RLS-checked)
```

Step-by-step in words:

1. **Browser** — `ItineraryPage.jsx` calls `generateItinerary()` from `services/api.js`.
   An axios _interceptor_ attaches the user's Supabase access token (a JWT).
2. **Vercel** rewrites `/api/*` to the serverless function `api/index.js`, which just exports the Express app.
3. **Express middleware chain** in `server/server.js` runs in this order:
   `helmet` (security headers) → `cors` → `express.json` (200 kb limit) → `apiLimiter`
   → `requireAuth` → (`aiLimiter` for AI routes) → route.
4. **Route** (`routes/itinerary.js`): `validate(schema)` → `requireTripMember` → handler.
5. **Handler** loads the trip's city, its places (tagged with vote score and HIGH/NORMAL priority),
   hotels, and an id→city map of _all_ places (to catch places from the wrong city).
6. **AI service** (`services/aiService.js`) builds the prompt, calls the model, validates, loops,
   repairs. Details in [03-ai-pipeline.md](03-ai-pipeline.md).
7. **Response** goes back with the itinerary plus `warnings` (what code had to fix),
   `attempts`, `tokens_used` and `km_per_day`.
8. **Browser** saves the itinerary to the `itinerary` table directly through Supabase.

## Folder-by-folder responsibilities

### `server/`

| Folder        | Responsibility                                                  | Rule of thumb                                                                                   |
| ------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `server.js`   | Wire up middleware + routes, export `app`                       | No business logic here                                                                          |
| `routes/`     | HTTP layer: read request, call a service, send response         | Thin; one file per resource                                                                     |
| `services/`   | Business logic                                                  | **Pure functions where possible** (validator, repair, expense split have no I/O → easy to test) |
| `prompts/`    | Every string sent to OpenAI                                     | Versioned (`PROMPT_VERSION = "v2"`)                                                             |
| `middleware/` | Cross-cutting checks (auth, membership, rate limit, validation) | Reusable, composable                                                                            |
| `validation/` | Zod schemas for request bodies                                  | Single source of truth for input shape                                                          |
| `utils/`      | Small helpers (haversine, prompt guard, error responses)        | No dependencies on routes                                                                       |
| `config/`     | Supabase client, planner constants                              | Tunable values in one place                                                                     |

This is a classic **layered architecture**: routes → services → data. The benefit you can
mention: the validator and repairer are pure functions, so they're covered by fast unit tests
without mocking HTTP or the database.

### `client/src/`

| Folder                       | Responsibility                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------ |
| `main.jsx`                   | Mounts React, wraps the app in `BrowserRouter` and `AuthProvider`, imports CSS |
| `App.jsx`                    | Route table + `ProtectedRoute` (landing page for signed-out visitors at `/`)   |
| `context/AuthContext.jsx`    | Holds the logged-in user; sign-in/up/out functions                             |
| `services/api.js`            | axios instance for our API, auto-attaches the token, signs out on 401          |
| `services/supabaseClient.js` | supabase-js client (anon key — safe to be public)                              |
| `pages/`                     | One component per screen                                                       |
| `components/`                | Shared UI (Sidebar, TripMap, WeatherWidget, LoadingSpinner, Icon)              |
| `data/destinations.js`       | Display info per city (code, tagline, photo URL builder)                       |

## Where secrets live

| Secret                                    | Where                                      | Exposed to browser?                                                      |
| ----------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------ |
| `OPENAI_KEY`                              | Server env (Vercel env vars / root `.env`) | **Never**                                                                |
| `SUPABASE_SERVICE_ROLE_KEY` (optional)    | Server env                                 | **Never** — it bypasses RLS                                              |
| `SUPABASE_KEY` / `VITE_SUPABASE_ANON_KEY` | Both                                       | Yes — the anon key is _designed_ to be public; RLS is what protects data |
| `VITE_GOOGLE_MAPS_API_KEY`                | Client                                     | Yes — restrict it by HTTP referrer in Google Cloud                       |
| `VITE_OPENWEATHER_API_KEY`                | Client                                     | Yes                                                                      |

Anything prefixed `VITE_` is baked into the JavaScript bundle at build time, so it's public by definition.

## Key design decisions (quick list)

1. **Validate AI output in code, don't trust it** — the core idea. → [03](03-ai-pipeline.md)
2. **Database-level authorization (RLS)** plus **app-level checks** (`requireTripMember`) —
   defence in depth. → [04](04-backend.md), [05](05-database.md)
3. **Per-request Supabase client** (`req.db`) that runs queries _as the user_ so RLS applies
   even on the server. → [04](04-backend.md)
4. **One deployment, one domain** — static site + API function on Vercel, so no CORS and no
   second host. → [07](07-testing-ci-deployment.md)
5. **Pure, testable services** — 105 tests run in a couple of seconds. → [07](07-testing-ci-deployment.md)
