const express = require("express");
const router = express.Router();
const supabase = require("../config/supabaseClient");
const { requireTripAdmin, fromParam } = require("../middleware/tripAccess");
const { validate } = require("../middleware/validate");
const { schemas } = require("../validation/schemas");
const { sendServerError } = require("../utils/http");

// PUT /api/trips/:id — update trip details (admin/creator only)
router.put("/:id", requireTripAdmin(fromParam("id")), validate(schemas.updateTrip), async (req, res) => {
  const db = req.db || supabase;
  try {
    const { title, destination_city, days, budget } = req.body;

    const { data, error } = await db
      .from("trips")
      .update({ title, destination_city, days, budget: budget ?? null })
      .eq("id", req.params.id)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (err) {
    console.error("Trip update error:", err.message);
    sendServerError(res, "Failed to update trip", err);
  }
});

// DELETE /api/trips/:id — delete trip (admin/creator only).
// Related rows (members, votes, wishlist, itinerary, expenses) go via ON DELETE CASCADE.
router.delete("/:id", requireTripAdmin(fromParam("id")), async (req, res) => {
  const db = req.db || supabase;
  try {
    const { data, error } = await db.from("trips").delete().eq("id", req.params.id).select("id");

    if (error) throw error;
    if (!data || data.length === 0) {
      return res.status(404).json({ error: "Trip not found" });
    }
    res.json({ success: true });
  } catch (err) {
    console.error("Trip delete error:", err.message);
    sendServerError(res, "Failed to delete trip", err);
  }
});

module.exports = router;
