const express = require("express");
const router = express.Router();
const supabase = require("../config/supabaseClient");
const { recommendHotels } = require("../services/aiService");
const { requireTripMember, fromBody } = require("../middleware/tripAccess");
const { validate } = require("../middleware/validate");
const { schemas } = require("../validation/schemas");
const { sendServerError } = require("../utils/http");

// GET /api/hotels?city=Goa&budget=luxury
router.get("/", async (req, res) => {
  try {
    const { city, budget } = req.query;
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);

    let query = supabase.from("hotels").select("*").order("rating", { ascending: false }).limit(limit);

    if (city) query = query.eq("city", city);
    if (budget) query = query.eq("price_category", budget);

    const { data, error } = await query;
    if (error) throw error;

    res.json(data);
  } catch (err) {
    console.error("Hotels fetch error:", err.message);
    res.status(500).json({ error: "Failed to fetch hotels" });
  }
});

// POST /api/hotels/recommend — AI chat-based hotel recommendations
router.post(
  "/recommend",
  validate(schemas.hotelRecommend),
  requireTripMember(fromBody("trip_id")),
  async (req, res) => {
    const db = req.db || supabase;
    try {
      const { trip_id, message } = req.body;

      // Get trip info
      const { data: trips, error: tripErr } = await db
        .from("trips")
        .select("destination_city, days, budget")
        .eq("id", trip_id);
      if (tripErr) throw tripErr;
      if (!trips || trips.length === 0) throw new Error("Trip not found");
      const trip = trips[0];

      // Get all hotels for this city
      const { data: hotels, error: hotelErr } = await db
        .from("hotels")
        .select("*")
        .eq("city", trip.destination_city)
        .order("rating", { ascending: false });
      if (hotelErr) throw hotelErr;

      // Call AI
      const result = await recommendHotels({
        city: trip.destination_city,
        hotels: hotels || [],
        userMessage: message,
        budget: trip.budget,
        days: trip.days,
      });

      res.json(result);
    } catch (err) {
      console.error("Hotel recommendation error:", err.message);
      sendServerError(res, "Failed to get recommendations", err);
    }
  }
);

module.exports = router;
