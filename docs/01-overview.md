# 01 · Overview — what Voyanta is and why it exists

## The problem

Planning a trip with friends usually happens in a group chat:

- Everyone drops links and ideas; nothing is collected in one place.
- Nobody knows what the group actually agrees on.
- Whoever ends up making the plan has to work out which places are near each other,
  what to see in the morning vs. at night, and how many places fit in a day.
- After the trip, splitting expenses is another round of messages.

An obvious fix is "just ask ChatGPT for an itinerary". That works badly:

- It **invents places** or puts a place from another city in your plan.
- It schedules a sunset point at 9 a.m.
- It plans 60+ km of driving in one day.
- It ignores what your group actually voted for.

## The solution

**Voyanta** is a group trip planner where the group decides together and the AI does the
tedious planning — but the AI's work is **checked and fixed** before anyone sees it.

### The user journey

1. **Create a trip** — pick a city (Udaipur, Jaipur, Goa, Manali, Kerala), number of days, budget.
   You get a 6-character invite code.
2. **Invite friends** — they join with the code.
3. **Wishlist** — everyone adds places they want to visit from a curated list (25 per city).
4. **Vote** — upvote / downvote places. Wishlisted and upvoted places become "priority".
5. **Generate itinerary** — the AI builds a day-by-day plan that _must_ include the priority places.
   The server validates and repairs it. You can then ask for edits in plain English
   ("make day 2 more relaxed").
6. **Hotels** — AI recommends hotels within the budget; you can chat for more specific picks.
7. **Explore** — see the route on a Google Map (with Street View) and a 5-day weather forecast.
8. **Expenses** — log who paid what; Voyanta shows who owes whom in the fewest payments.

## Features at a glance

| Feature                             | Where it runs                                  | Key file                                                       |
| ----------------------------------- | ---------------------------------------------- | -------------------------------------------------------------- |
| Sign up / sign in (email or Google) | Supabase Auth                                  | `client/src/context/AuthContext.jsx`                           |
| Create / join trip, invite code     | Browser → Supabase                             | `client/src/pages/DashboardPage.jsx`                           |
| Wishlist, voting                    | Browser → Supabase (+ server for vote tallies) | `WishlistPage.jsx`, `VotingPage.jsx`, `server/routes/votes.js` |
| **AI itinerary (generate + edit)**  | Server → OpenAI, validated + repaired          | `server/services/aiService.js`                                 |
| Hotel recommendations               | Server → OpenAI                                | `server/routes/hotels.js`                                      |
| Route distance & optimisation       | Server (haversine + nearest-neighbour)         | `server/utils/haversine.js`                                    |
| Map, Street View, weather           | Browser → Google Maps / OpenWeather            | `TripMap.jsx`, `WeatherWidget.jsx`                             |
| Expense split                       | Server (greedy settlement)                     | `server/services/expenseSplit.js`                              |
| Landing page                        | Browser                                        | `client/src/pages/LandingPage.jsx`                             |

## Tech stack — and why each piece

| Layer           | Choice                                               | Why this and not something else                                                                                                                                                                |
| --------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend        | **React 19 + Vite**                                  | Component model fits many screens sharing state (auth, trip). Vite gives instant dev reloads and a small production build.                                                                     |
| Routing         | **React Router 7**                                   | Standard client-side routing; supports protected routes.                                                                                                                                       |
| Backend         | **Node.js + Express**                                | Same language as the frontend; Express is minimal and its middleware model makes auth → access check → validation → handler very readable.                                                     |
| Database + Auth | **Supabase** (PostgreSQL)                            | Gives a real relational database, built-in auth (email + Google OAuth), and **Row Level Security** so the database itself enforces "only trip members see trip data". No auth server to write. |
| AI              | **OpenAI `gpt-4o-mini`**                             | Cheap (≈ ₹0.28 per validated itinerary) and fast, with JSON mode. A bigger model would cost more; the validator + repair loop closes most of the quality gap.                                  |
| Validation      | **Zod**                                              | One library for both API request validation and checking the _shape_ of the AI's JSON.                                                                                                         |
| Maps            | **Google Maps JS API** (`@vis.gl/react-google-maps`) | Markers, polylines for routes, Street View.                                                                                                                                                    |
| Weather         | **OpenWeather API**                                  | Free 5-day forecast.                                                                                                                                                                           |
| Testing         | **Jest + Supertest**                                 | Unit tests for pure logic, Supertest to hit the Express app without a running server.                                                                                                          |
| Quality         | **ESLint + Prettier + GitHub Actions**               | Every push is linted, tested and built automatically.                                                                                                                                          |
| Hosting         | **Vercel**                                           | Serves the React build from a CDN and runs Express as one serverless function on the same domain (no CORS issues, no separate server to manage).                                               |

## What makes this project interesting (the "engineering story")

Most student AI projects call an LLM and show whatever comes back. Voyanta treats the LLM as an
**unreliable component** and builds a system around it:

1. **Prompts are specific** — the rules in the prompt match the validator's rules one-to-one.
2. **A validator** checks 14 kinds of rule break using the real database (not the AI's word).
3. **A repair loop** sends the exact errors back to the model, up to 3 times.
4. **A deterministic repairer** fixes whatever is still wrong in code (removing invented places,
   reordering stops by distance, swapping stops between days…).
5. **An evaluation harness** proves it works: 50 test trips, old vs. new, same scoring.
6. **Security** around the AI: prompt-injection filtering, user text wrapped as data,
   per-user rate limits on AI routes so nobody can burn the OpenAI budget.

That story — _measure, find the weakness, engineer around it, measure again_ — is what to lead
with in interviews. See [08-interview-prep.md](08-interview-prep.md).

## Project history (be honest about this in interviews)

- Started as a **team hackathon prototype**: the core screens, Supabase schema and a single-shot
  AI planner.
- Then hardened into a production-quality project:
  - **Phase 1** — security: auth on every API route, trip-membership checks, Zod validation,
    rate limiting, helmet, strict CORS, no secrets in the repo.
  - **Phase 2** — itinerary validator + LLM repair loop + code repair.
  - **Phase 3** — evaluation harness with a real 50-trip run (₹18 total cost).
  - **Phase 4** — 105 tests, ESLint/Prettier, GitHub Actions CI.
  - **Phase 5** — prompts moved to versioned files, prompt-injection defence, README.
  - **After that** — full UI redesign ("travel journal" theme), new loading animation, landing page,
    new Supabase project, Google sign-in, Vercel deployment.

When asked "what did _you_ do?", talk about the phases above.
