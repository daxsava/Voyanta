// Tunable rules for itinerary validation and repair. Override via env where useful.
const num = (v, fallback) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : fallback);

module.exports = {
  MIN_STOPS_PER_DAY: 3,
  MAX_STOPS_PER_DAY: 5,
  MAX_HOURS_PER_DAY: 12,
  // Average city travel speed used to turn haversine km into hours.
  TRAVEL_SPEED_KMH: num(process.env.TRAVEL_SPEED_KMH, 25),
  // Extra LLM calls allowed after the first one, when the validator finds errors.
  MAX_REPAIR_ATTEMPTS: num(process.env.MAX_REPAIR_ATTEMPTS, 3),
  TIME_SLOTS: ["morning", "afternoon", "evening", "night"],
};
