const { z } = require("zod");

const uuid = z.string().uuid({ message: "must be a valid UUID" });
const shortText = z.string().trim().max(500, { message: "must be at most 500 characters" });
const budget = z.coerce.number().positive({ message: "must be a positive number" });
const coord = z.coerce.number().finite();

// A single stop as the client sends it back (itinerary edits / route optimisation).
const stop = z
  .object({
    place: z.string().max(200).nullish(),
    name: z.string().max(200).nullish(),
    place_id: z.coerce.number().int().positive().nullish(),
    time_of_day: z.string().max(20).nullish(),
    duration_hours: z.coerce.number().min(0).max(24).nullish(),
    notes: z.string().max(1000).nullish(),
    is_hidden_gem: z.boolean().nullish(),
    latitude: coord.nullish(),
    longitude: coord.nullish(),
    lat: coord.nullish(),
    lng: coord.nullish(),
  })
  .passthrough();

const stops = z.array(stop).max(30);

// { day_1: [...stops], day_2: [...] } — at most 14 days.
const itineraryMap = z
  .record(z.string().max(20), stops)
  .refine((o) => Object.keys(o).length <= 14, { message: "at most 14 days" });

const tripIdBody = z.object({ trip_id: uuid });

const schemas = {
  generateItinerary: tripIdBody.extend({
    preferences: shortText.optional(),
    hotel_location: z.object({ lat: coord, lng: coord }).optional(),
    budget: budget.optional(),
  }),

  editItinerary: tripIdBody.extend({
    current_itinerary: itineraryMap,
    edit_instruction: shortText.min(1, { message: "is required" }),
  }),

  hotelRecommend: tripIdBody.extend({
    message: shortText.min(1, { message: "is required" }),
  }),

  updateTrip: z.object({
    title: z.string().trim().min(1).max(120),
    destination_city: z.string().trim().min(1).max(60),
    days: z.coerce.number().int().min(1).max(14),
    budget: budget.nullable().optional(),
  }),

  optimizePlaces: z.object({ places: stops }),

  optimizeTrip: tripIdBody.extend({ itinerary: itineraryMap }),
};

module.exports = { schemas, uuid };
