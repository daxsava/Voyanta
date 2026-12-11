const express = require("express");
const router = express.Router();
const supabase = require("../config/supabaseClient");
const { calculateRouteDistance, optimizeRoute } = require("../utils/haversine");
const { requireTripMember, fromBody } = require("../middleware/tripAccess");
const { validate } = require("../middleware/validate");
const { schemas } = require("../validation/schemas");
const { sendServerError } = require("../utils/http");

// Helper: enrich places with lat/lng from database if missing
async function enrichPlaces(places) {
  const needsEnrich = places.filter((p) => p.place_id && !(p.latitude || p.lat));
  if (needsEnrich.length === 0) return places;

  const ids = needsEnrich.map((p) => p.place_id).filter(Boolean);
  if (ids.length === 0) return places;

  const { data: dbPlaces } = await supabase.from("places").select("id, name, latitude, longitude").in("id", ids);

  const placeMap = {};
  (dbPlaces || []).forEach((p) => {
    placeMap[p.id] = p;
  });

  return places.map((p) => {
    if ((p.latitude || p.lat) && (p.longitude || p.lng)) return p;
    const db = placeMap[p.place_id];
    if (!db) return p;
    return { ...p, latitude: db.latitude, longitude: db.longitude, name: p.name || p.place || db.name };
  });
}

// POST /api/optimize — optimize a single day's route
router.post("/", validate(schemas.optimizePlaces), async (req, res) => {
  try {
    const { places } = req.body;
    if (!places || !Array.isArray(places)) {
      return res.status(400).json({ error: "places array is required" });
    }

    const enriched = await enrichPlaces(places);
    const result = optimizeRoute(enriched);
    res.json(result);
  } catch (err) {
    console.error("Route optimization error:", err.message);
    res.status(500).json({ error: "Failed to optimize route" });
  }
});

// POST /api/optimize/distance — calculate route distance without optimizing
router.post("/distance", validate(schemas.optimizePlaces), async (req, res) => {
  try {
    const { places } = req.body;
    if (!places || !Array.isArray(places)) {
      return res.status(400).json({ error: "places array is required" });
    }

    const enriched = await enrichPlaces(places);
    const result = calculateRouteDistance(enriched);
    res.json(result);
  } catch (err) {
    console.error("Distance calculation error:", err.message);
    res.status(500).json({ error: "Failed to calculate distance" });
  }
});

// POST /api/optimize/trip — optimize all days for a trip's itinerary
router.post("/trip", validate(schemas.optimizeTrip), requireTripMember(fromBody("trip_id")), async (req, res) => {
  try {
    const { trip_id, itinerary } = req.body;
    if (!itinerary) {
      return res.status(400).json({ error: "itinerary object is required" });
    }

    // Fetch place details to get lat/lng
    const placeIds = [];
    Object.values(itinerary).forEach((dayPlaces) => {
      dayPlaces.forEach((p) => {
        if (p.place_id) placeIds.push(p.place_id);
      });
    });

    let placeMap = {};
    if (placeIds.length > 0) {
      const { data: placesData } = await supabase
        .from("places")
        .select("id, name, latitude, longitude")
        .in("id", placeIds);

      (placesData || []).forEach((p) => {
        placeMap[p.id] = p;
      });
    }

    // Optimize each day
    const optimizedItinerary = {};
    const dayStats = {};

    Object.entries(itinerary).forEach(([dayKey, dayPlaces]) => {
      // Enrich places with lat/lng from database
      const enrichedPlaces = dayPlaces.map((p) => {
        const dbPlace = placeMap[p.place_id] || {};
        return {
          ...p,
          latitude: dbPlace.latitude || p.latitude || p.lat,
          longitude: dbPlace.longitude || p.longitude || p.lng,
          name: p.place || dbPlace.name || `Place #${p.place_id}`,
        };
      });

      const result = optimizeRoute(enrichedPlaces);

      // Map back to original format
      optimizedItinerary[dayKey] = result.optimizedPlaces.map((p) => ({
        place: p.place || p.name,
        place_id: p.place_id,
        time_of_day: p.time_of_day,
        duration_hours: p.duration_hours,
        notes: p.notes,
        is_hidden_gem: p.is_hidden_gem || false,
      }));

      dayStats[dayKey] = {
        totalKm: result.totalKm,
        totalEstimatedMinutes: result.totalEstimatedMinutes,
        originalTotalKm: result.originalTotalKm,
        improvement: result.improvement,
        segments: result.segments,
      };
    });

    res.json({
      trip_id,
      itinerary: optimizedItinerary,
      stats: dayStats,
      reasoning: "Routes optimized using nearest-neighbor algorithm to minimize travel distance.",
    });
  } catch (err) {
    console.error("Trip optimization error:", err.message);
    sendServerError(res, "Failed to optimize trip routes", err);
  }
});

module.exports = router;
