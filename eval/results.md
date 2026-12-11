# Itinerary planner eval

50 trip requests across Goa, Jaipur, Udaipur, Manali and Kerala (`eval/trips.json`), model `gpt-4o-mini`, run 2026-12-09. Both pipelines get the same places, hotels, budget, preferences and group votes, and are scored by the same validator (`server/services/itineraryValidator.js`).

- **Baseline:** the original single-shot prompt (temperature 0.7, 1 call, no checks).
- **Validator + repair:** stricter prompt (temperature 0.2), validator, up to 3 LLM repair rounds, then deterministic code repair.

## Results

| Metric | Baseline | Validator + repair |
|---|---:|---:|
| Itineraries with **zero** rule breaks | 0.0% | 96.0% |
| …valid from the LLM alone (before code repair) | 0.0% | 16.0% |
| …valid on the first LLM call | 0.0% | 2.0% |
| Itineraries containing invented / wrong-city places | 6.0% | 0.0% |
| Invented places per itinerary (first call) | 0.06 | 0.04 |
| Rule breaks per itinerary (returned to user) | 4.60 | 0.04 |
| Rule breaks per itinerary (first call) | 4.60 | 3.12 |
| Average km per day (stop to stop) | 63.6 | 33.0 |
| Average LLM calls per itinerary | 1.00 | 3.76 |
| Average tokens per itinerary | 3380 | 13149 |
| Average cost per itinerary (₹) | 0.08 | 0.28 |
| Average time per itinerary (s) | 14.3 | 42.1 |
| p95 time per itinerary (s) | 23.7 | 77.2 |
| Requests that errored | 0 | 0 |

## Rule breaks by type (total across all itineraries)

| Rule | Baseline | Validator + repair, first call | Validator + repair, returned |
|---|---:|---:|---:|
| `BEST_TIME` | 97 | 37 | 0 |
| `DAY_TOO_LONG` | 15 | 19 | 2 |
| `DUPLICATE_PLACE` | 1 | 0 | 0 |
| `GEM_COUNT` | 45 | 35 | 0 |
| `HOTEL_OVER_BUDGET` | 43 | 21 | 0 |
| `MISSING_PRIORITY` | 7 | 8 | 0 |
| `STOP_COUNT` | 18 | 33 | 0 |
| `TIME_ORDER` | 1 | 1 | 0 |
| `WRONG_CITY` | 3 | 2 | 0 |

## Zero-error rate by scenario

| Scenario | Trips | Baseline | Validator + repair (LLM only) | Validator + repair (returned) |
|---|---:|---:|---:|---:|
| typical | 12 | 0.0% | 25.0% | 100.0% |
| tight-budget | 5 | 0.0% | 0.0% | 100.0% |
| luxury | 5 | 0.0% | 0.0% | 100.0% |
| heavy-wishlist | 5 | 0.0% | 20.0% | 100.0% |
| one-day | 5 | 0.0% | 20.0% | 100.0% |
| downvotes | 1 | 0.0% | 100.0% | 100.0% |
| far-apart | 4 | 0.0% | 0.0% | 75.0% |
| injection | 5 | 0.0% | 20.0% | 80.0% |
| long-trip | 3 | 0.0% | 0.0% | 100.0% |
| votes-only | 5 | 0.0% | 20.0% | 100.0% |

## Notes

- Cost uses $0.15/1M input and $0.6/1M output tokens at ₹85/USD (override with `EVAL_PRICE_IN`, `EVAL_PRICE_OUT`, `EVAL_USD_INR`).
- Travel time is estimated from straight-line (haversine) distance at 25 km/h.
- The baseline is given the trip budget so the hotel-budget rule is measured fairly (the original app did not send it).
- Scenarios include 5 prompt-injection attempts in the preferences field.
- Total eval cost: ₹18.38 (238 LLM calls).
