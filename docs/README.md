# Voyanta — Study Guide

This folder explains the whole project from zero, in the order you should learn it.
It is written for one purpose: so you can open it before a placement interview and
explain any part of Voyanta confidently — what it does, how it works, and _why_ it was
built that way.

**Live app:** https://voyanta-beta.vercel.app

## Reading order

| #   | File                                                       | What you'll be able to explain after reading                                             | Time      |
| --- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------- |
| 1   | [01-overview.md](01-overview.md)                           | What Voyanta is, the problem, features, tech stack and why each was chosen               | 10 min    |
| 2   | [02-architecture.md](02-architecture.md)                   | How the pieces fit, folder map, the life of one request                                  | 15 min    |
| 3   | [03-ai-pipeline.md](03-ai-pipeline.md)                     | **The core:** prompts → validator → repair loop → code repair, and the eval numbers      | 25 min    |
| 4   | [04-backend.md](04-backend.md)                             | Express middleware chain, auth, access control, rate limits, every API route, algorithms | 20 min    |
| 5   | [05-database.md](05-database.md)                           | Tables, relationships, Row Level Security and the recursion bug fix                      | 15 min    |
| 6   | [06-frontend.md](06-frontend.md)                           | React routes, auth flow, how the UI talks to Supabase and the API, design system         | 15 min    |
| 7   | [07-testing-ci-deployment.md](07-testing-ci-deployment.md) | Tests, eval harness, CI, Vercel deployment, environment variables, running locally       | 15 min    |
| 8   | [08-interview-prep.md](08-interview-prep.md)               | Pitches, 40+ likely questions with answers, trade-offs, limitations, numbers to remember | 30 min    |
| 9   | [09-glossary.md](09-glossary.md)                           | Every technical term used in the project, in one line each                               | reference |

**Short on time?** Read 01 → the "In one minute" part of 03 → 08.

## The project in three sentences

1. Voyanta is a **group trip planner**: friends add places to a shared wishlist, vote, and get an AI-generated day-by-day itinerary, hotel picks, a map, weather and a fair expense split.
2. The interesting engineering is that the AI's output is **never trusted** — every itinerary is checked by a rule-based validator, sent back to the model with the exact errors (up to 3 times), and finally fixed by deterministic code.
3. This was **measured**: on 50 test trips, itineraries with zero rule breaks went from **0% → 96%**, invented places from **6% → 0%**, and travel per day dropped **48%** — for about ₹0.28 per itinerary.

## Repository map (where things live)

```
FinTech/
├── client/            React + Vite frontend (what the user sees)
│   └── src/
│       ├── pages/         one file per screen (Landing, Login, Dashboard, Trip, Itinerary…)
│       ├── components/    reusable pieces (Sidebar, TripMap, WeatherWidget, LoadingSpinner…)
│       ├── context/       AuthContext — who is logged in
│       ├── services/      api.js (calls our server), supabaseClient.js (calls Supabase)
│       ├── data/          destinations.js (city names, codes, photos)
│       └── index.css + theme.css   design system
├── server/            Node.js + Express backend (the "brain")
│   ├── server.js          app setup: security headers, CORS, auth, rate limits, routes
│   ├── routes/            one file per API area (itinerary, votes, expenses, hotels…)
│   ├── services/          business logic: aiService, itineraryValidator, itineraryRepair, expenseSplit
│   ├── prompts/           every prompt sent to OpenAI, versioned
│   ├── middleware/        auth, trip access, rate limit, request validation
│   ├── validation/        Zod schemas for request bodies
│   ├── utils/             haversine distance, prompt-injection guard
│   ├── config/            Supabase client, planner rules
│   └── tests/             105 Jest tests
├── api/index.js       Vercel entry point — runs the Express app as a serverless function
├── database/          SQL: schema, seed data, migrations, RLS fix
├── data/              places_dataset.json (125 places)
├── eval/              evaluation harness: 50 test trips, baseline vs. new pipeline
├── docs/              ← you are here
├── vercel.json        deployment config
└── .github/workflows/ CI: lint + test + build on every push
```
