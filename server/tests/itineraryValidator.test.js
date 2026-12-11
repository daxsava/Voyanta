const { validateItinerary } = require("../services/itineraryValidator");
const { makeCtx, stop, validPlan } = require("./helpers/testCity");

const codesOf = (plan, ctx = makeCtx()) => validateItinerary(plan, ctx).errors.map((e) => e.code);

describe("itineraryValidator", () => {
  test("accepts a plan that follows every rule", () => {
    const result = validateItinerary(validPlan(), makeCtx());
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  test("reports km per day from stop-to-stop haversine distance", () => {
    const { stats } = validateItinerary(validPlan(), makeCtx());
    expect(Object.keys(stats.km_per_day)).toEqual(["day1", "day2"]);
    expect(stats.km_per_day.day1).toBeGreaterThan(0);
    expect(stats.km_per_day.day1).toBeLessThan(15);
  });

  describe("shape (Zod)", () => {
    test("rejects output without an itinerary object", () => {
      expect(codesOf({ days: [] })).toContain("SCHEMA");
    });
    test("rejects a non-numeric place_id and an unknown time_of_day", () => {
      const plan = { itinerary: { day1: [{ place_id: "abc", time_of_day: "lunch" }] } };
      expect(codesOf(plan)).toEqual(["SCHEMA", "SCHEMA"]);
    });
    test("accepts numeric strings and capitalised time slots", () => {
      const plan = validPlan();
      plan.itinerary.day1[0] = { ...plan.itinerary.day1[0], place_id: "1", time_of_day: "Morning" };
      expect(codesOf(plan)).toEqual([]);
    });
  });

  describe("places", () => {
    test("flags a place_id that does not exist", () => {
      const plan = validPlan();
      plan.itinerary.day1[1] = stop(999, "morning");
      expect(codesOf(plan)).toContain("UNKNOWN_PLACE");
    });

    test("flags a place from another city", () => {
      const plan = validPlan();
      plan.itinerary.day1[1] = stop(100, "morning");
      const errors = validateItinerary(plan, makeCtx()).errors;
      expect(errors.map((e) => e.code)).toContain("WRONG_CITY");
      expect(errors.find((e) => e.code === "WRONG_CITY").message).toMatch(/Elsewhere/);
    });

    test("flags the same place used twice", () => {
      const plan = validPlan();
      plan.itinerary.day2[0] = stop(1);
      expect(codesOf(plan)).toContain("DUPLICATE_PLACE");
    });
  });

  describe("days and stops", () => {
    test("flags a missing day", () => {
      const plan = validPlan();
      delete plan.itinerary.day2;
      expect(codesOf(plan)).toContain("DAY_COUNT");
    });

    test("flags an extra day", () => {
      const plan = validPlan();
      plan.itinerary.day3 = [stop(12), stop(4), stop(9)];
      expect(codesOf(plan)).toContain("DAY_COUNT");
    });

    test("flags day keys that are not dayN", () => {
      const plan = validPlan();
      plan.itinerary["Day 2"] = plan.itinerary.day2;
      delete plan.itinerary.day2;
      expect(codesOf(plan)).toEqual(expect.arrayContaining(["BAD_DAY_KEY", "DAY_COUNT"]));
    });

    test("flags a day with fewer than 3 stops", () => {
      const plan = validPlan();
      plan.itinerary.day2 = [stop(10), stop(3)];
      expect(codesOf(plan)).toContain("STOP_COUNT");
    });

    test("flags a day with more than 5 stops", () => {
      const plan = validPlan();
      plan.itinerary.day2 = [stop(10), stop(3), stop(4), stop(6), stop(7), stop(12)];
      expect(codesOf(plan)).toContain("STOP_COUNT");
    });
  });

  describe("time", () => {
    test("flags a day over 12 hours of visits + travel", () => {
      const plan = validPlan();
      // Far Falls is ~130 km away: ~10 h of travel at 25 km/h on top of the visits.
      plan.itinerary.day2 = [stop(11), stop(3), stop(6), stop(7)];
      const result = validateItinerary(plan, makeCtx());
      expect(result.errors.map((e) => e.code)).toContain("DAY_TOO_LONG");
      expect(result.stats.per_day.day2.total_hours).toBeGreaterThan(12);
    });

    test("travel speed is configurable", () => {
      const plan = validPlan();
      plan.itinerary.day2 = [stop(11), stop(3), stop(6), stop(7)];
      expect(codesOf(plan, makeCtx({ travelSpeedKmh: 200 }))).not.toContain("DAY_TOO_LONG");
    });

    test("counts hotel legs only when the group's hotel location is known", () => {
      const farHotel = { lat: 10.9, lng: 76.9 };
      expect(codesOf(validPlan(), makeCtx({ hotelLocation: farHotel }))).toContain("DAY_TOO_LONG");
    });

    test("flags stops out of morning → afternoon → evening → night order", () => {
      const plan = validPlan();
      plan.itinerary.day2 = [stop(10), stop(6), stop(3), stop(7)];
      expect(codesOf(plan)).toContain("TIME_ORDER");
    });

    test("flags a place scheduled outside its best time of day", () => {
      const plan = validPlan();
      plan.itinerary.day2[3] = stop(7, "evening"); // Night Club is a night place
      expect(codesOf(plan)).toContain("BEST_TIME");
    });
  });

  describe("group priorities", () => {
    test("flags a wishlisted / upvoted place that was left out", () => {
      const plan = validPlan();
      plan.itinerary.day1[3] = stop(9); // replace Beach (priority) with Secret Cafe
      const errors = validateItinerary(plan, makeCtx()).errors;
      expect(errors.find((e) => e.code === "MISSING_PRIORITY").message).toMatch(/Beach/);
    });

    test("can be switched off", () => {
      const plan = validPlan();
      plan.itinerary.day1[3] = stop(12, "night");
      expect(codesOf(plan, makeCtx({ requirePriority: false }))).not.toContain("MISSING_PRIORITY");
    });
  });

  describe("hidden gems", () => {
    test("flags a plan with no hidden gem when one is required", () => {
      const plan = validPlan();
      plan.itinerary.day1[2] = stop(3); // swap Hidden Garden for Market
      plan.itinerary.day2[1] = stop(4);
      expect(codesOf(plan)).toContain("GEM_COUNT");
    });

    test("flags more than one hidden gem", () => {
      const plan = validPlan();
      plan.itinerary.day2[2] = stop(9); // Secret Cafe (2nd gem) instead of Sunset Point
      expect(codesOf(plan)).toContain("GEM_COUNT");
    });

    test("allows several gems when the group picked all of them", () => {
      const plan = validPlan();
      plan.itinerary.day2[2] = stop(9);
      expect(codesOf(plan, makeCtx({ priorityIds: [5, 8, 9] }))).not.toContain("GEM_COUNT");
    });

    test("still flags an extra gem the group did not pick", () => {
      const plan = validPlan(); // gem 8 is not a group pick
      plan.itinerary.day2[2] = stop(9);
      expect(codesOf(plan, makeCtx({ priorityIds: [5, 9] }))).toContain("GEM_COUNT");
    });

    test("does not require a gem when requireOneGem is false", () => {
      const plan = validPlan();
      plan.itinerary.day2[2] = stop(9);
      expect(codesOf(plan, makeCtx({ requireOneGem: false }))).not.toContain("GEM_COUNT");
    });
  });

  describe("hotels", () => {
    test("flags a hotel that is not in the list", () => {
      const plan = validPlan();
      plan.hotel_recommendations = [{ hotel_id: 42, name: "Imaginary Resort" }];
      expect(codesOf(plan)).toContain("UNKNOWN_HOTEL");
    });

    test("flags a hotel above the per-night budget (budget / days)", () => {
      const plan = validPlan();
      plan.hotel_recommendations = [{ hotel_id: 2 }]; // ₹9000 > ₹3000
      const errors = validateItinerary(plan, makeCtx()).errors;
      expect(errors.find((e) => e.code === "HOTEL_OVER_BUDGET").message).toMatch(/3000/);
    });

    test("skips the budget check when there is no budget", () => {
      const plan = validPlan();
      plan.hotel_recommendations = [{ hotel_id: 2 }];
      expect(codesOf(plan, makeCtx({ budget: undefined }))).not.toContain("HOTEL_OVER_BUDGET");
    });
  });
});
