const supabase = require("../config/supabaseClient");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Looks up the caller's membership of a trip.
 * Returns { trip, membership } where either may be null.
 */
async function getTripAccess(tripId, userId, db = supabase) {
  const { data: trips, error: tripErr } = await db.from("trips").select("id, created_by").eq("id", tripId);
  if (tripErr) throw tripErr;
  const trip = trips?.[0] || null;
  if (!trip) return { trip: null, membership: null };

  const { data: rows, error: memErr } = await db
    .from("trip_members")
    .select("role")
    .eq("trip_id", tripId)
    .eq("user_id", userId);
  if (memErr) throw memErr;

  return { trip, membership: rows?.[0] || null };
}

/**
 * Builds middleware that checks req.user can access the trip.
 * @param {(req) => string} getTripId  where to read the trip id from
 * @param {{ adminOnly?: boolean }} opts  adminOnly = trip admin or creator
 */
function tripGuard(getTripId, { adminOnly = false } = {}) {
  return async (req, res, next) => {
    const tripId = getTripId(req);
    if (!tripId || !UUID_RE.test(String(tripId))) {
      return res.status(400).json({ error: "A valid trip id is required" });
    }

    try {
      const { trip, membership } = await getTripAccess(tripId, req.user.id, req.db || supabase);
      if (!trip) return res.status(404).json({ error: "Trip not found" });

      const isCreator = trip.created_by === req.user.id;
      if (!membership && !isCreator) {
        return res.status(403).json({ error: "You are not a member of this trip" });
      }
      if (adminOnly && !isCreator && membership?.role !== "admin") {
        return res.status(403).json({ error: "Only the trip admin can do this" });
      }

      req.trip = { id: trip.id, role: isCreator ? "admin" : membership.role };
      return next();
    } catch (err) {
      console.error("Trip access check failed:", err.message);
      return res.status(500).json({ error: "Failed to verify trip access" });
    }
  };
}

const fromParam = (name) => (req) => req.params[name];
const fromBody = (name) => (req) => req.body?.[name];

const requireTripMember = (getTripId) => tripGuard(getTripId);
const requireTripAdmin = (getTripId) => tripGuard(getTripId, { adminOnly: true });

module.exports = { requireTripMember, requireTripAdmin, fromParam, fromBody, getTripAccess };
