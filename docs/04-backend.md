# 04 · Backend — Express API, security and algorithms

Entry point: `server/server.js`. On Vercel it runs as a serverless function through `api/index.js`
(which is just `module.exports = require("../server/server.js")`). Locally it listens on port 3001.

## 1. The middleware chain (order matters)

Express runs middleware **top to bottom**. This is the exact order in `server.js`:

| #   | Middleware                                                  | What it does                                                                      | Why it's here                                                                |
| --- | ----------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1   | `app.set("trust proxy", 1)`                                 | Trust one proxy hop for the client IP                                             | On Vercel the real IP is in `X-Forwarded-For`; rate limiting needs it        |
| 2   | `helmet()`                                                  | Adds security headers (CSP, no-sniff, frame-deny, HSTS…)                          | Cheap protection against common browser attacks                              |
| 3   | `cors({ origin: allowlist })`                               | Only origins in `FRONTEND_URL` get CORS headers                                   | Stops other websites calling the API from a user's browser                   |
| 4   | `express.json({ limit: "200kb" })`                          | Parse JSON bodies, reject huge ones                                               | Prevents memory abuse                                                        |
| 5   | `GET /api/health`                                           | `{ status: "ok" }`                                                                | Uptime checks; deliberately before auth                                      |
| 6   | `apiLimiter`                                                | 100 requests / 15 min **per IP**                                                  | Basic abuse protection                                                       |
| 7   | auth gate                                                   | `requireAuth` on everything except public `GET /api/places` and `GET /api/hotels` | Catalogue data is public; everything else needs a login                      |
| 8   | `aiLimiter` on `/api/itinerary` and `/api/hotels/recommend` | 10 requests / 15 min **per user**                                                 | Protects the OpenAI budget; keyed by user id so one account can't rotate IPs |
| 9   | routes                                                      | Per-route: `validate(schema)` → `requireTripMember/Admin` → handler               |                                                                              |
| 10  | error handler                                               | 400 for malformed JSON, 413 for too large, 500 otherwise                          | Consistent error shape, no stack traces leaked                               |

**Fail-safe startup:** in production, if `FRONTEND_URL` isn't set the server refuses to start
(`process.exit(1)`) rather than run with an open CORS policy.

## 2. Authentication — `middleware/auth.js`

```
Authorization: Bearer <Supabase access token (JWT)>
```

1. Reject with **401** if the header is missing or not `Bearer`.
2. Ask Supabase to verify the token: `supabase.auth.getUser(token)`.
3. On success set `req.user = { id, email }` and **`req.db`**.

### `req.db` — the per-request database client

This is a subtle, good-to-explain design:

- If the server has the **service-role key**, `req.db` is the admin client (bypasses RLS; the app-level
  checks below do the authorization).
- If not (our deployment), `req.db = supabase.forUser(token)` — a client created with the **anon key
  plus the user's token**. Every query then runs _as that user_, so Postgres **Row Level Security**
  applies even to server queries.

```js
supabase.forUser = (accessToken) =>
  createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
```

Why it matters: the server never needs a key that can read everyone's data. Least privilege.

## 3. Authorization — `middleware/tripAccess.js`

Logged in ≠ allowed. `requireTripMember(getTripId)` and `requireTripAdmin(getTripId)`:

1. Read the trip id (from URL param or body); **400** if it isn't a valid UUID.
2. Load the trip and the caller's row in `trip_members`.
3. **404** if the trip doesn't exist, **403** if the caller isn't a member (or creator).
4. For admin-only routes (edit / delete trip), **403** unless creator or `role = 'admin'`.
5. Sets `req.trip = { id, role }`.

This prevents **IDOR** (Insecure Direct Object Reference) — guessing another trip's id and reading its data.

Note: without the service-role key, RLS hides trips you're not in, so a non-member gets 404 instead of 403. Either way, no data leaks.

## 4. Input validation — `middleware/validate.js` + `validation/schemas.js`

`validate(schema)` runs a **Zod** schema on `req.body`; on failure → **400** with field-level details:

```json
{ "error": "Invalid request", "details": [{ "path": "trip_id", "message": "must be a valid UUID" }] }
```

On success it **replaces** `req.body` with the parsed value (so numbers are coerced and unknown junk is shaped).
Examples of limits: free text ≤ 500 chars, ≤ 14 days, ≤ 30 stops per day, budget must be positive.

## 5. Error handling — `utils/http.js`

`sendServerError(res, "Failed to generate itinerary", err)` → 500 with a generic message.
The internal `err.message` is included as `detail` **only outside production**, so attackers learn nothing
from errors while developers still get useful messages locally.

## 6. API reference

All paths start with `/api`. 🔒 = requires login. 👥 = must be a trip member. 👑 = trip admin. 🤖 = AI rate limit.

| Method | Path                      | Auth   | What it does                            | Route file                |
| ------ | ------------------------- | ------ | --------------------------------------- | ------------------------- |
| GET    | `/health`                 | —      | Health check                            | `server.js`               |
| GET    | `/places?city=&category=` | —      | Places catalogue (sorted by rating)     | `routes/places.js`        |
| GET    | `/hotels?city=&budget=`   | —      | Hotels catalogue                        | `routes/hotels.js`        |
| POST   | `/itinerary/generate`     | 🔒👥🤖 | AI itinerary (validated + repaired)     | `routes/itinerary.js`     |
| POST   | `/itinerary/edit`         | 🔒👥🤖 | AI edit of an existing itinerary        | `routes/itinerary.js`     |
| POST   | `/hotels/recommend`       | 🔒👥🤖 | AI hotel chat                           | `routes/hotels.js`        |
| GET    | `/votes/:tripId`          | 🔒👥   | Vote totals per place, with voter names | `routes/votes.js`         |
| GET    | `/expenses/split/:tripId` | 🔒👥   | Who owes whom                           | `routes/expenses.js`      |
| GET    | `/members/:tripId`        | 🔒👥   | Members with names / avatars            | `routes/members.js`       |
| GET    | `/wishlist/:tripId`       | 🔒👥   | Who wishlisted what                     | `routes/wishlistUsers.js` |
| PUT    | `/trips/:id`              | 🔒👑   | Update trip details                     | `routes/trips.js`         |
| DELETE | `/trips/:id`              | 🔒👑   | Delete trip (cascades to everything)    | `routes/trips.js`         |
| POST   | `/optimize`               | 🔒     | Reorder one day's stops by distance     | `routes/optimize.js`      |
| POST   | `/optimize/distance`      | 🔒     | Total km for an ordered list            | `routes/optimize.js`      |
| POST   | `/optimize/trip`          | 🔒👥   | Optimise every day of a trip            | `routes/optimize.js`      |

Status codes used: **200** ok, **400** bad input, **401** not logged in, **403** not allowed,
**404** not found, **413** body too large, **429** rate limited, **500** server error.

## 7. Algorithms in the backend

### Haversine distance — `utils/haversine.js`

Straight-line ("great-circle") distance between two lat/lng points on a sphere:

```
a = sin²(Δlat/2) + cos(lat1)·cos(lat2)·sin²(Δlng/2)
d = 2R · atan2(√a, √(1−a))        R = 6371 km
```

Used for day distances, the 12-hour rule and route ordering. **Limitation:** roads aren't straight,
so real travel is longer — that's why the planner assumes a slow 25 km/h. A real routing API
(Google Directions) would be more accurate but costs money per call.

### Route optimisation — nearest neighbour

`optimizeRoute(places)`: keep the first stop, then repeatedly visit the nearest unvisited stop.
Returns the new order, total km and the improvement over the original order. O(n²).
This is a **greedy heuristic for the Travelling Salesman Problem** (TSP is NP-hard; for ≤ 5 stops
greedy is fast and good enough).

### Expense settlement — `services/expenseSplit.js`

1. `total` = sum of expenses; `per_person = total / members` (equal split).
2. `balance = paid − per_person` (positive = is owed, negative = owes).
3. Split into **debtors** and **creditors**, each sorted largest first.
4. **Greedy:** the biggest debtor pays the biggest creditor `min(debt, credit)`; whoever reaches 0 moves on.
5. Ignore amounts below ₹0.01 (floating-point noise); round to 2 decimals.

Result: at most **(members − 1)** transfers. Example: A paid ₹900, B ₹0, C ₹0 → per person ₹300 →
B pays A ₹300, C pays A ₹300. Two transfers instead of a messy web.

Complexity: O(n log n) for sorting. (Finding the true _minimum_ number of transfers is NP-hard;
greedy gives ≤ n − 1, which is what apps like Splitwise do in practice.)

## 8. Configuration — environment variables (server)

| Variable                                   | Required      | Purpose                                                           |
| ------------------------------------------ | ------------- | ----------------------------------------------------------------- |
| `SUPABASE_URL`                             | yes           | Supabase project URL                                              |
| `SUPABASE_KEY`                             | yes*          | Anon key (used for per-user clients)                              |
| `SUPABASE_SERVICE_ROLE_KEY`                | optional      | Admin key; if set, the server uses it instead of per-user clients |
| `OPENAI_KEY`                               | yes           | OpenAI API key                                                    |
| `NODE_ENV`                                 | prod          | `production` hides error details and requires `FRONTEND_URL`      |
| `FRONTEND_URL`                             | prod          | Comma-separated allowed origins for CORS                          |
| `TRUST_PROXY_HOPS`                         | no (1)        | Proxy hops for client IP                                          |
| `RATE_LIMIT_MAX` / `AI_RATE_LIMIT_MAX`     | no (100 / 10) | Requests per 15 minutes                                           |
| `MAX_REPAIR_ATTEMPTS` / `TRAVEL_SPEED_KMH` | no (3 / 25)   | Planner tuning                                                    |
| `PORT`                                     | no (3001)     | Local port                                                        |
