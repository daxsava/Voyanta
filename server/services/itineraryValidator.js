/**
 * Itinerary validator.
 *
 * Checks an LLM-produced itinerary against hard rules using the real places/hotels
 * data, and returns a list of specific, machine- and model-readable errors.
 * Pure: no I/O, so it is cheap to run after every LLM attempt and easy to unit test.
 */
const { z } = require("zod");
const { haversineDistance } = require("../utils/haversine");
const cfg = require("../config/planner");

const SLOT_INDEX = Object.fromEntries(cfg.TIME_SLOTS.map((s, i) => [s, i]));
const DAY_KEY_RE = /^day(\d+)$/;

// ── LLM output shape ─────────────────────────────────
const lower = (v) => (typeof v === "string" ? v.trim().toLowerCase() : v);

const llmStopSchema = z
  .object({
    place: z.string().optional(),
    place_id: z.coerce.number().int().positive(),
    time_of_day: z.preprocess(lower, z.enum(cfg.TIME_SLOTS)),
    duration_hours: z.coerce.number().nonnegative().optional(),
    notes: z.string().nullish(),
    is_hidden_gem: z.boolean().optional(),
  })
  .passthrough();

const llmHotelSchema = z
  .object({
    hotel_id: z.coerce.number().int().positive(),
    reason: z.string().optional(),
  })
  .passthrough();

const llmOutputSchema = z
  .object({
    itinerary: z.record(z.string(), z.array(llmStopSchema)),
    hotel_recommendations: z.array(llmHotelSchema).optional(),
    reasoning: z.string().optional(),
  })
  .passthrough();

// ── Context ──────────────────────────────────────────
/**
 * Build the lookup context the validator and repairer need.
 * @param {object} p
 * @param {number} p.days                trip length
 * @param {number} [p.budget]            total trip budget in ₹ (per night = budget / days)
 * @param {object[]} p.places            this city's places; may carry priority: "HIGH"
 * @param {Map<number,string>} [p.allPlaceCities]  id -> city for every place (detects wrong-city ids)
 * @param {object[]} [p.hotels]          this city's hotels
 * @param {{lat:number,lng:number}} [p.hotelLocation]
 * @param {boolean} [p.requireOneGem]    exactly one hidden gem required (when the city has any)
 * @param {boolean} [p.requirePriority]  wishlisted / upvoted places must be included
 */
function buildContext({
  days,
  budget,
  places,
  allPlaceCities,
  hotels = [],
  hotelLocation,
  requireOneGem = true,
  requirePriority = true,
  travelSpeedKmh = cfg.TRAVEL_SPEED_KMH,
}) {
  const placesById = new Map(places.map((p) => [Number(p.id), p]));
  const gemIds = new Set(places.filter((p) => p.is_hidden_gem).map((p) => Number(p.id)));
  const priorityIds = new Set(places.filter((p) => p.priority === "HIGH").map((p) => Number(p.id)));
  const budgetNum = Number(budget);
  return {
    days: Number(days),
    placesById,
    allPlaceCities: allPlaceCities || new Map(),
    hotelsById: new Map(hotels.map((h) => [Number(h.id), h])),
    budgetPerNight: budgetNum > 0 && days > 0 ? Math.round(budgetNum / days) : null,
    hotelLocation: hotelLocation || null,
    gemIds,
    priorityIds,
    requireOneGem: requireOneGem && gemIds.size > 0,
    requirePriority,
    travelSpeedKmh,
    minStops: cfg.MIN_STOPS_PER_DAY,
    maxStops: cfg.MAX_STOPS_PER_DAY,
    maxHoursPerDay: cfg.MAX_HOURS_PER_DAY,
  };
}

// ── Helpers ──────────────────────────────────────────
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const coordsOf = (p) =>
  p && p.latitude != null && p.longitude != null ? { lat: Number(p.latitude), lng: Number(p.longitude) } : null;
const km = (a, b) => (a && b ? haversineDistance(a.lat, a.lng, b.lat, b.lng) : 0);

/** Visit hours for a stop: the dataset's average visit time is the source of truth. */
function visitHours(stop, place) {
  const avg = Number(place?.average_visit_duration_hours);
  if (avg > 0) return avg;
  const own = Number(stop.duration_hours);
  return own > 0 ? own : 2;
}

/** Sorted [dayNumber, key, stops] for keys that look like "dayN". */
function dayEntries(itinerary) {
  return Object.entries(itinerary || {})
    .map(([key, stops]) => {
      const m = DAY_KEY_RE.exec(key);
      return m ? [Number(m[1]), key, stops] : null;
    })
    .filter(Boolean)
    .sort((a, b) => a[0] - b[0]);
}

/**
 * Distance and time for one day. km = stop-to-stop distance (what the UI shows);
 * travel hours also include hotel -> first stop and last stop -> hotel when the group's hotel location is known.
 */
function dayStats(stops, ctx, hotel) {
  const pts = stops.map((s) => coordsOf(ctx.placesById.get(Number(s.place_id)))).filter(Boolean);
  let stopKm = 0;
  for (let i = 0; i < pts.length - 1; i++) stopKm += km(pts[i], pts[i + 1]);
  const hotelKm = hotel && pts.length ? km(hotel, pts[0]) + km(pts[pts.length - 1], hotel) : 0;
  const visit = stops.reduce((s, st) => s + visitHours(st, ctx.placesById.get(Number(st.place_id))), 0);
  const travel = (stopKm + hotelKm) / ctx.travelSpeedKmh;
  return {
    km: round(stopKm, 1),
    km_with_hotel: round(stopKm + hotelKm, 1),
    visit_hours: round(visit, 1),
    travel_hours: round(travel, 1),
    total_hours: round(visit + travel, 1),
  };
}

// ── Validate ─────────────────────────────────────────
/**
 * @returns {{ ok: boolean, errors: {code:string, message:string, day?:string, place_id?:number}[],
 *             stats: { per_day: object, km_per_day: object } }}
 */
function validateItinerary(raw, ctx) {
  const errors = [];
  const add = (code, message, extra = {}) => errors.push({ code, message, ...extra });

  const parsed = llmOutputSchema.safeParse(raw);
  if (!parsed.success) {
    parsed.error.issues.slice(0, 10).forEach((i) =>
      add("SCHEMA", `Invalid JSON shape at "${i.path.join(".") || "(root)"}": ${i.message}`)
    );
    return { ok: false, errors, stats: { per_day: {}, km_per_day: {} } };
  }
  const out = parsed.data;

  // Day keys and count
  const badKeys = Object.keys(out.itinerary).filter((k) => !DAY_KEY_RE.test(k));
  badKeys.forEach((k) => add("BAD_DAY_KEY", `Day key "${k}" is invalid; use "day1" … "day${ctx.days}".`));
  const days = dayEntries(out.itinerary);
  const nums = days.map(([n]) => n);
  const expected = Array.from({ length: ctx.days }, (_, i) => i + 1);
  if (nums.length !== ctx.days || expected.some((n, i) => nums[i] !== n)) {
    add(
      "DAY_COUNT",
      `The itinerary must have exactly ${ctx.days} days (day1 … day${ctx.days}); got ${nums.length} [${days.map((d) => d[1]).join(", ")}].`
    );
  }

  const seen = new Map(); // place_id -> first day key
  // Hotel legs count only when the group told us where they stay (recommended hotels are suggestions).
  const hotel = ctx.hotelLocation;
  const perDay = {};
  const kmPerDay = {};
  let gemCount = 0;
  let nonPriorityGems = 0;

  for (const [, key, stops] of days) {
    if (stops.length < ctx.minStops || stops.length > ctx.maxStops) {
      add("STOP_COUNT", `${key} has ${stops.length} stops; each day needs ${ctx.minStops}-${ctx.maxStops}.`, { day: key });
    }

    let lastSlot = -1;
    const validStops = [];
    for (const stop of stops) {
      const id = Number(stop.place_id);
      const place = ctx.placesById.get(id);
      if (!place) {
        const otherCity = ctx.allPlaceCities.get(id);
        if (otherCity) {
          add("WRONG_CITY", `${key}: place_id ${id} ("${stop.place || "?"}") is in ${otherCity}, not this city. Remove it.`, { day: key, place_id: id });
        } else {
          add("UNKNOWN_PLACE", `${key}: place_id ${id} ("${stop.place || "?"}") does not exist in the places list. Use only listed ids.`, { day: key, place_id: id });
        }
        continue;
      }
      validStops.push(stop);

      if (seen.has(id)) {
        add("DUPLICATE_PLACE", `${key}: "${place.name}" (id ${id}) is already used on ${seen.get(id)}. Each place may appear once.`, { day: key, place_id: id });
      } else {
        seen.set(id, key);
      }

      const slot = SLOT_INDEX[stop.time_of_day];
      if (slot < lastSlot) {
        add("TIME_ORDER", `${key}: "${place.name}" (${stop.time_of_day}) comes after a later time slot. Order stops morning → afternoon → evening → night.`, { day: key, place_id: id });
      }
      lastSlot = Math.max(lastSlot, slot);

      if (place.best_time_of_day && stop.time_of_day !== place.best_time_of_day) {
        add("BEST_TIME", `${key}: "${place.name}" is scheduled in the ${stop.time_of_day} but is best visited in the ${place.best_time_of_day}.`, { day: key, place_id: id });
      }

      if (ctx.gemIds.has(id)) {
        gemCount++;
        if (!ctx.priorityIds.has(id)) nonPriorityGems++;
      }
    }

    const s = dayStats(validStops, ctx, hotel);
    perDay[key] = s;
    kmPerDay[key] = s.km;
    if (s.total_hours > ctx.maxHoursPerDay) {
      add(
        "DAY_TOO_LONG",
        `${key}: ${s.visit_hours}h visiting + ${s.travel_hours}h travel (${s.km_with_hotel} km at ${ctx.travelSpeedKmh} km/h) = ${s.total_hours}h, over the ${ctx.maxHoursPerDay}h limit. Use fewer or closer places.`,
        { day: key }
      );
    }
  }

  // Group priorities (wishlisted or upvoted)
  if (ctx.requirePriority) {
    for (const id of ctx.priorityIds) {
      if (!seen.has(id)) {
        const p = ctx.placesById.get(id);
        add("MISSING_PRIORITY", `"${p.name}" (id ${id}) was wishlisted or upvoted by the group and must be included.`, { place_id: id });
      }
    }
  }

  // Hidden gems: exactly one (gems the group prioritised are allowed on top)
  if (ctx.requireOneGem) {
    if (gemCount === 0) {
      add("GEM_COUNT", "Include exactly 1 hidden gem from the HIDDEN GEMS list; none was included.");
    } else if (gemCount > 1 && nonPriorityGems > 0) {
      add("GEM_COUNT", `Include exactly 1 hidden gem; ${gemCount} were included. Replace the extra ones with regular places.`);
    }
  }

  // Hotels
  for (const rec of out.hotel_recommendations || []) {
    const h = ctx.hotelsById.get(Number(rec.hotel_id));
    if (!h) {
      add("UNKNOWN_HOTEL", `hotel_id ${rec.hotel_id} ("${rec.name || "?"}") is not in the hotels list. Use only listed hotel ids.`);
    } else if (ctx.budgetPerNight && Number(h.price_per_night) > ctx.budgetPerNight) {
      add("HOTEL_OVER_BUDGET", `"${h.name}" costs ₹${h.price_per_night}/night, above the ₹${ctx.budgetPerNight}/night budget.`);
    }
  }

  return { ok: errors.length === 0, errors, stats: { per_day: perDay, km_per_day: kmPerDay } };
}

module.exports = {
  validateItinerary,
  buildContext,
  llmOutputSchema,
  dayEntries,
  dayStats,
  visitHours,
  coordsOf,
  SLOT_INDEX,
  DAY_KEY_RE,
};
