# 09 · Glossary

| Term                             | Meaning (in this project)                                                                                                           |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Anon key**                     | Supabase's public API key. Safe in the browser because RLS controls what it can access.                                             |
| **API route**                    | A URL + HTTP method the Express server handles, e.g. `POST /api/itinerary/generate`.                                                |
| **axios interceptor**            | A function axios runs before every request / after every response; used to attach the token and handle 401s.                        |
| **Baseline**                     | The original single-shot planner, used as the "before" in the evaluation.                                                           |
| **Cold start**                   | Extra delay when a serverless function starts after being idle.                                                                     |
| **CORS**                         | Browser rule that blocks a page from calling another origin's API unless that API allows it. Our server allows only `FRONTEND_URL`. |
| **Defence in depth**             | Several independent security layers (RLS + app checks + validation) so one failure doesn't expose data.                             |
| **Dependency injection**         | Passing a dependency in (e.g. a fake OpenAI client) instead of hard-coding it, which makes testing easy.                            |
| **Deterministic**                | Same input → same output every time. The code repair is deterministic; the LLM is not.                                              |
| **Eval / evaluation harness**    | Script that runs many test inputs through a pipeline and scores the outputs (`eval/run.js`).                                        |
| **Express middleware**           | A function `(req, res, next)` that runs before the route handler — auth, validation, rate limits.                                   |
| **gpt-4o-mini**                  | OpenAI's small, cheap model used for all AI features.                                                                               |
| **Greedy algorithm**             | Makes the locally best choice at each step (nearest stop, largest debtor ↔ largest creditor).                                       |
| **Hallucination**                | An LLM producing something false with confidence — here, places that don't exist or are in another city.                            |
| **Haversine formula**            | Great-circle distance between two lat/lng points on a sphere.                                                                       |
| **helmet**                       | Express middleware that sets security-related HTTP headers.                                                                         |
| **Hidden gem**                   | A place with high rating but low popularity; each itinerary includes exactly one.                                                   |
| **Hill climbing / local search** | Repeatedly try small changes and keep only those that improve the score.                                                            |
| **IDOR**                         | Insecure Direct Object Reference — accessing someone else's data by changing an id. Prevented by `requireTripMember` + RLS.         |
| **IntersectionObserver**         | Browser API that tells you when an element scrolls into view (landing-page fade-ins).                                               |
| **JSON mode**                    | OpenAI option that forces syntactically valid JSON output.                                                                          |
| **JWT**                          | JSON Web Token — the signed access token Supabase issues at sign-in; sent as `Authorization: Bearer …`.                             |
| **Nearest neighbour**            | Greedy route heuristic: always go to the closest unvisited stop.                                                                    |
| **Normalise**                    | Overwrite names, coordinates and durations in the AI output with values from the database.                                          |
| **OAuth**                        | Protocol behind "Continue with Google": Google confirms who you are and Supabase issues a session.                                  |
| **p95 latency**                  | 95% of requests finish faster than this (77 s for the full pipeline).                                                               |
| **Priority place**               | A place that is wishlisted or has a positive vote score; must appear in the itinerary.                                              |
| **Prompt injection**             | User text that tries to override the AI's instructions.                                                                             |
| **Prompt versioning**            | Tracking prompt changes with a version number (`PROMPT_VERSION = "v2"`) tied to eval runs.                                          |
| **Rate limiting**                | Capping requests per time window (100 / 15 min per IP; 10 AI / 15 min per user).                                                    |
| **Repair loop**                  | Sending the validator's exact errors back to the LLM and asking for a corrected answer (up to 3 times).                             |
| **`req.db`**                     | The per-request Supabase client; runs queries as the logged-in user so RLS applies.                                                 |
| **RLS (Row Level Security)**     | Postgres feature: per-row access rules evaluated with `auth.uid()`.                                                                 |
| **`SECURITY DEFINER`**           | A Postgres function that runs with its owner's rights; used to avoid RLS recursion.                                                 |
| **Serverless function**          | Code that runs on demand per request without a permanently running server (our Express app on Vercel).                              |
| **Service-role key**             | Supabase admin key that bypasses RLS. Optional here; never sent to the browser.                                                     |
| **SPA**                          | Single-page application — React handles navigation in the browser; the server always returns `index.html`.                          |
| **Supabase**                     | Hosted Postgres + Auth + auto-generated REST API.                                                                                   |
| **Temperature**                  | LLM randomness setting; 0.2 here for consistent, rule-following output.                                                             |
| **TSP**                          | Travelling Salesman Problem — shortest route through all stops; NP-hard, so we use heuristics.                                      |
| **Validator**                    | Pure function that checks an itinerary against 14 rules and returns precise error messages.                                         |
| **Vite**                         | Frontend build tool and dev server (fast reloads, `/api` proxy in development).                                                     |
| **Zod**                          | TypeScript-first schema library used to validate request bodies and the AI's JSON shape.                                            |
