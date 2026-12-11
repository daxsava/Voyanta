/**
 * A tiny synthetic city for tests. 0.01° ≈ 1.1 km, so every place except "Far Falls"
 * (≈130 km away) is within a few km of the others.
 */
const { buildContext } = require("../../services/itineraryValidator");

const place = (id, name, best, hours, lat, lng, rating, extra = {}) => ({
  id,
  name,
  city: "Testville",
  category: "nature",
  best_time_of_day: best,
  average_visit_duration_hours: hours,
  latitude: lat,
  longitude: lng,
  rating,
  is_hidden_gem: false,
  ...extra,
});

const PLACES = [
  place(1, "Morning Fort", "morning", 2, 10.0, 76.0, 4.5),
  place(2, "Old Temple", "morning", 1.5, 10.01, 76.0, 4.2),
  place(3, "Market", "afternoon", 2, 10.02, 76.01, 4.0),
  place(4, "Museum", "afternoon", 1.5, 10.0, 76.02, 4.3),
  place(5, "Beach", "evening", 2, 10.03, 76.0, 4.6),
  place(6, "Sunset Point", "evening", 1, 10.02, 76.03, 4.4),
  place(7, "Night Club", "night", 3, 10.01, 76.02, 4.1),
  place(8, "Hidden Garden", "afternoon", 1, 10.015, 76.015, 4.7, { is_hidden_gem: true }),
  place(9, "Secret Cafe", "evening", 1, 10.025, 76.005, 4.5, { is_hidden_gem: true }),
  place(10, "Lake", "morning", 2, 10.04, 76.03, 4.0),
  place(11, "Far Falls", "morning", 3, 10.9, 76.9, 4.8),
  place(12, "Night Market", "night", 2, 10.03, 76.02, 3.9),
];

const OTHER_CITY_PLACE = { id: 100, city: "Elsewhere" };

const HOTELS = [
  { id: 1, name: "Budget Inn", area: "Centre", latitude: 10.01, longitude: 76.01, rating: 4.0, price_per_night: 1500, price_category: "budget" },
  { id: 2, name: "Grand Palace", area: "Hill", latitude: 10.02, longitude: 76.02, rating: 4.8, price_per_night: 9000, price_category: "luxury" },
];

const allPlaceCities = new Map([...PLACES.map((p) => [p.id, p.city]), [OTHER_CITY_PLACE.id, OTHER_CITY_PLACE.city]]);

/** Context for a 2-day trip, ₹6000 budget (₹3000/night), Beach (5) wishlisted by the group. */
function makeCtx(overrides = {}) {
  const { priorityIds = [5], ...rest } = overrides;
  const places = PLACES.map((p) => ({ ...p, priority: priorityIds.includes(p.id) ? "HIGH" : "NORMAL" }));
  return buildContext({ days: 2, budget: 6000, places, allPlaceCities, hotels: HOTELS, ...rest });
}

const stop = (id, time) => {
  const p = PLACES.find((x) => x.id === id);
  return { place: p ? p.name : "Unknown", place_id: id, time_of_day: time || (p && p.best_time_of_day) || "morning", duration_hours: 2 };
};

/** A plan that satisfies every rule for makeCtx(). */
function validPlan() {
  return {
    itinerary: {
      day1: [stop(1), stop(2), stop(8), stop(5)],
      day2: [stop(10), stop(3), stop(6), stop(7)],
    },
    hotel_recommendations: [{ hotel_id: 1, name: "Budget Inn", reason: "central" }],
    reasoning: "grouped by area",
  };
}

module.exports = { PLACES, HOTELS, allPlaceCities, makeCtx, stop, validPlan };
