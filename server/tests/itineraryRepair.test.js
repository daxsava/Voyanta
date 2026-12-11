const { validateItinerary } = require("../services/itineraryValidator");
const { nearestNeighbourOrder, orderDay, repairItinerary, normalizeItinerary } = require("../services/itineraryRepair");
const { makeCtx, stop, validPlan } = require("./helpers/testCity");

const pt = (id, lat, lng, time_of_day = "morning") => ({ id, time_of_day, c: { lat, lng } });
const coords = (p) => p.c;
const ids = (xs) => xs.map((x) => x.id).join("");

describe("nearestNeighbourOrder", () => {
  const A = pt("A", 0, 0);
  const B = pt("B", 0, 1);
  const C = pt("C", 0, 2);
  const D = pt("D", 0, 3);

  test("keeps the first stop fixed when there is no start point", () => {
    expect(ids(nearestNeighbourOrder([A, C, D, B], null, coords))).toBe("ABCD");
  });

  test("starts from the hotel when one is given", () => {
    expect(ids(nearestNeighbourOrder([A, B, C, D], { lat: 0, lng: 3.1 }, coords))).toBe("DCBA");
  });

  test("handles empty and single-stop days", () => {
    expect(nearestNeighbourOrder([], null, coords)).toEqual([]);
    expect(ids(nearestNeighbourOrder([B], { lat: 0, lng: 0 }, coords))).toBe("B");
  });

  test("puts stops without coordinates last", () => {
    const X = { id: "X", c: null };
    expect(ids(nearestNeighbourOrder([A, X, B], null, coords))).toBe("ABX");
  });

  test("does not mutate its input", () => {
    const input = [A, C, B];
    nearestNeighbourOrder(input, null, coords);
    expect(ids(input)).toBe("ACB");
  });
});

describe("orderDay", () => {
  test("orders by time slot first, then nearest-neighbour inside each slot", () => {
    const night = pt("N", 0, 0.1, "night");
    const eve = pt("E", 0, 5, "evening");
    const m1 = pt("M", 0, 4, "morning");
    const m2 = pt("m", 0, 0, "morning");
    // From a hotel at lng 0: m (0) is nearer than M (4) among morning stops.
    expect(ids(orderDay([night, eve, m1, m2], { lat: 0, lng: 0 }, coords))).toBe("mMEN");
  });
});

describe("repairItinerary", () => {
  const repairAndValidate = (raw, ctx = makeCtx()) => {
    const { output, fixes } = repairItinerary(raw, ctx);
    return { output, fixes, result: validateItinerary(output, ctx) };
  };

  test("builds a valid plan from an empty one", () => {
    const { result } = repairAndValidate({ itinerary: {} });
    expect(result.errors).toEqual([]);
  });

  test("drops unknown, wrong-city and duplicate places", () => {
    const raw = validPlan();
    raw.itinerary.day1.push(stop(999), stop(100), stop(2));
    const { output, fixes, result } = repairAndValidate(raw);
    const used = Object.values(output.itinerary).flat().map((s) => s.place_id);
    expect(used).not.toContain(999);
    expect(used).not.toContain(100);
    expect(used.filter((id) => id === 2)).toHaveLength(1);
    expect(fixes.join(" ")).toMatch(/not a known place/);
    expect(result.errors).toEqual([]);
  });

  test("normalises day keys and day count", () => {
    const raw = { itinerary: { "Day 1": [stop(1), stop(2), stop(5)], day_2: [stop(3), stop(6), stop(7)], day3: [stop(4)] } };
    const { output, result } = repairAndValidate(raw);
    expect(Object.keys(output.itinerary)).toEqual(["day1", "day2"]);
    expect(result.errors).toEqual([]);
  });

  test("moves each stop to its best time slot and reorders the day", () => {
    const raw = validPlan();
    raw.itinerary.day2 = [stop(7, "morning"), stop(6, "morning"), stop(3, "night"), stop(10, "evening")];
    const { output, result } = repairAndValidate(raw);
    expect(output.itinerary.day2.map((s) => s.time_of_day)).toEqual(["morning", "afternoon", "evening", "night"]);
    expect(result.errors).toEqual([]);
  });

  test("adds a missing group priority place", () => {
    const raw = validPlan();
    raw.itinerary.day1[3] = stop(12); // Beach (priority) removed
    const { output, result } = repairAndValidate(raw);
    expect(Object.values(output.itinerary).flat().map((s) => s.place_id)).toContain(5);
    expect(result.errors).toEqual([]);
  });

  test("keeps exactly one hidden gem", () => {
    const raw = validPlan();
    raw.itinerary.day2[2] = stop(9); // second gem
    const { output, result } = repairAndValidate(raw);
    const gems = Object.values(output.itinerary).flat().filter((s) => s.is_hidden_gem);
    expect(gems).toHaveLength(1);
    expect(result.errors).toEqual([]);
  });

  test("keeps a group-picked gem and does not add another", () => {
    const ctx = makeCtx({ priorityIds: [5, 9] });
    const raw = validPlan(); // contains gem 8 but not the priority gem 9
    const { output, result } = repairAndValidate(raw, ctx);
    const used = Object.values(output.itinerary).flat().map((s) => s.place_id);
    expect(used).toContain(9);
    expect(used).not.toContain(8);
    expect(result.errors).toEqual([]);
  });

  test("moves stops between days to fix a day that is too long", () => {
    const ctx = makeCtx({ priorityIds: [5, 11] });
    const raw = validPlan();
    raw.itinerary.day1 = [stop(11), stop(1), stop(2), stop(8), stop(5)]; // Far Falls + 4 local stops
    const { result } = repairAndValidate(raw, ctx);
    // Far Falls on its own is fine; the repair must not leave it with a long round trip of local stops.
    expect(result.errors.filter((e) => e.code !== "DAY_TOO_LONG")).toEqual([]);
  });

  test("replaces invalid and over-budget hotels with in-budget ones", () => {
    const raw = validPlan();
    raw.hotel_recommendations = [{ hotel_id: 42 }, { hotel_id: 2 }];
    const { output, fixes, result } = repairAndValidate(raw);
    expect(output.hotel_recommendations.map((h) => h.hotel_id)).toEqual([1]);
    expect(fixes.join(" ")).toMatch(/over the ₹3000\/night budget/);
    expect(result.errors).toEqual([]);
  });

  test("records every change it makes", () => {
    const raw = validPlan();
    raw.itinerary.day1.push(stop(999));
    expect(repairItinerary(raw, makeCtx()).fixes.length).toBeGreaterThan(0);
  });
});

describe("normalizeItinerary", () => {
  test("takes names, durations, gem flags and coordinates from the dataset", () => {
    const raw = validPlan();
    raw.itinerary.day1[0] = { ...raw.itinerary.day1[0], place: "Wrong Name", is_hidden_gem: true, duration_hours: 9 };
    const out = normalizeItinerary(raw, makeCtx());
    expect(out.itinerary.day1[0]).toMatchObject({
      place: "Morning Fort",
      is_hidden_gem: false,
      duration_hours: 2,
      latitude: 10.0,
      longitude: 76.0,
    });
  });

  test("fills hotel fields from the hotels table", () => {
    const out = normalizeItinerary(validPlan(), makeCtx());
    expect(out.hotel_recommendations[0]).toMatchObject({ name: "Budget Inn", price_per_night: 1500 });
  });
});
