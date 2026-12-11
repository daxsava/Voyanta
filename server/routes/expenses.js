const express = require("express");
const router = express.Router();
const supabase = require("../config/supabaseClient");
const { requireTripMember, fromParam } = require("../middleware/tripAccess");
const { computeSplit } = require("../services/expenseSplit");

// GET /api/expenses/split/:tripId — calculate per-person split
router.get("/split/:tripId", requireTripMember(fromParam("tripId")), async (req, res) => {
  const db = req.db || supabase;
  try {
    const { tripId } = req.params;

    // 1. Fetch all expenses for the trip
    const { data: expenses, error: expErr } = await db.from("expenses").select("*").eq("trip_id", tripId);
    if (expErr) throw expErr;

    // 2. Fetch trip members
    const { data: members, error: memErr } = await db.from("trip_members").select("user_id").eq("trip_id", tripId);
    if (memErr) throw memErr;

    const memberIds = [...new Set(members.map((m) => m.user_id))];

    // 3. Fetch user names
    const { data: users } = await db.from("users").select("id, full_name, email").in("id", memberIds);
    const nameMap = {};
    (users || []).forEach((u) => {
      nameMap[u.id] = u.full_name || u.email || u.id.slice(0, 8);
    });

    // 4. Equal split + greedy settlements
    res.json(computeSplit(expenses, memberIds, nameMap));
  } catch (err) {
    console.error("Expense split error:", err.message);
    res.status(500).json({ error: "Failed to calculate split" });
  }
});

module.exports = router;
