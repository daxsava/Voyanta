const express = require("express");
const router = express.Router();
const supabase = require("../config/supabaseClient");
const { generateItinerary, editItinerary } = require("../services/aiService");
const { requireTripMember, fromBody } = require("../middleware/tripAccess");
const { validate } = require("../middleware/validate");
const { schemas } = require("../validation/schemas");
const { sendServerError } = require("../utils/http");

/**
 * Loads everything the planner and validator need for a trip:
 * the trip, its city's places tagged with group priority, hotels, and an
 * id -> city map of all places (to detect places from another city).
 */
async function loadPlanningData(tripId, db = supabase) {
  const { data: trips, error: tripErr } = await db.from("trips").select("*").eq("id", tripId);
  if (tripErr) throw tripErr;
  if (!trips || trips.length === 0) throw new Error("Trip not found");
  const trip = trips[0];
  const city = trip.destination_city;

  const [placesRes, allRes, votesRes, wishRes, hotelsRes] = await Promise.all([
    db.from("places").select("*").eq("city", city),
    db.from("places").select("id, city"),
    db.from("votes").select("place_id, vote").eq("trip_id", tripId),
    db.from("wishlist").select("place_id").eq("trip_id", tripId),
    db.from("hotels").select("*").eq("city", city).order("rating", { ascending: false }),
  ]);
  if (placesRes.error) throw placesRes.error;
  if (!placesRes.data || placesRes.data.length === 0) throw new Error("No places found for " + city);

  const voteTally = {};
  (votesRes.data || []).forEach((v) => {
    voteTally[v.place_id] = (voteTally[v.place_id] || 0) + v.vote;
  });
  const wishlistedIds = new Set((wishRes.data || []).map((w) => w.place_id));

  const places = placesRes.data.map((p) => ({
    ...p,
    vote_score: voteTally[p.id] || 0,
    is_wishlisted: wishlistedIds.has(p.id),
    priority: wishlistedIds.has(p.id) || (voteTally[p.id] || 0) > 0 ? "HIGH" : "NORMAL",
  }));

  const allPlaceCities = new Map((allRes.data || []).map((p) => [Number(p.id), p.city]));

  return { trip, city, places, hotels: hotelsRes.data || [], allPlaceCities };
}

// POST /api/itinerary/generate
router.post(
  "/generate",
  validate(schemas.generateItinerary),
  requireTripMember(fromBody("trip_id")),
  async (req, res) => {
    try {
      const { trip_id, preferences, hotel_location, budget } = req.body;
      const { trip, city, places, hotels, allPlaceCities } = await loadPlanningData(trip_id, req.db);

      const result = await generateItinerary({
        city,
        days: trip.days,
        places,
        preferences,
        hotelLocation: hotel_location,
        hotels,
        budget: budget ?? trip.budget,
        allPlaceCities,
      });

      // Frontend saves the itinerary to Supabase.
      res.json({ trip_id, destination: city, days: trip.days, ...result });
    } catch (err) {
      console.error("Itinerary generation error:", err.message);
      sendServerError(res, "Failed to generate itinerary", err);
    }
  }
);

// POST /api/itinerary/edit
router.post("/edit", validate(schemas.editItinerary), requireTripMember(fromBody("trip_id")), async (req, res) => {
  try {
    const { trip_id, current_itinerary, edit_instruction } = req.body;
    const { trip, city, places, allPlaceCities } = await loadPlanningData(trip_id, req.db);

    const result = await editItinerary({
      city,
      days: trip.days,
      currentItinerary: current_itinerary,
      editInstruction: edit_instruction,
      places,
      allPlaceCities,
    });

    res.json({ trip_id, ...result });
  } catch (err) {
    console.error("Itinerary edit error:", err.message);
    sendServerError(res, "Failed to edit itinerary", err);
  }
});

module.exports = router;
