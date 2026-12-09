/**
 * Haversine distance between two lat/lng points.
 * Returns distance in kilometers.
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Calculate total route distance for an ordered array of places.
 * Each place must have { latitude, longitude } or { lat, lng }.
 * Returns { totalKm, segments } where segments is an array of { from, to, distanceKm }.
 */
function calculateRouteDistance(places) {
  const segments = [];
  let totalKm = 0;

  for (let i = 0; i < places.length - 1; i++) {
    const a = places[i];
    const b = places[i + 1];
    const lat1 = a.latitude ?? a.lat;
    const lng1 = a.longitude ?? a.lng;
    const lat2 = b.latitude ?? b.lat;
    const lng2 = b.longitude ?? b.lng;

    if (lat1 == null || lng1 == null || lat2 == null || lng2 == null) continue;

    const dist = haversineDistance(lat1, lng1, lat2, lng2);
    totalKm += dist;
    segments.push({
      from: a.name || a.place || `Stop ${i + 1}`,
      to: b.name || b.place || `Stop ${i + 2}`,
      distanceKm: Math.round(dist * 100) / 100,
      estimatedMinutes: estimateTravelMinutes(dist),
    });
  }

  return {
    totalKm: Math.round(totalKm * 100) / 100,
    totalEstimatedMinutes: segments.reduce((s, seg) => s + seg.estimatedMinutes, 0),
    segments,
  };
}

/**
 * Estimate travel time in minutes based on distance.
 * Uses conservative city travel speeds:
 * - < 2 km: walking (5 km/h)
 * - 2-10 km: auto/rickshaw (20 km/h)
 * - > 10 km: car/taxi (35 km/h)
 */
function estimateTravelMinutes(distanceKm) {
  if (distanceKm < 2) return Math.round((distanceKm / 5) * 60);
  if (distanceKm < 10) return Math.round((distanceKm / 20) * 60);
  return Math.round((distanceKm / 35) * 60);
}

/**
 * Nearest-neighbor route optimization.
 * Reorders places to minimize total travel distance.
 * Keeps the first place fixed (usually the morning activity).
 * Returns { optimizedPlaces, totalKm, improvement }.
 */
function optimizeRoute(places) {
  if (!places || places.length <= 2) {
    const route = calculateRouteDistance(places || []);
    return {
      optimizedPlaces: places || [],
      ...route,
      originalTotalKm: route.totalKm,
      improvement: 0,
    };
  }

  // Calculate original distance
  const originalRoute = calculateRouteDistance(places);

  // Nearest-neighbor starting from the first place
  const remaining = [...places];
  const optimized = [remaining.shift()]; // Keep first place fixed

  while (remaining.length > 0) {
    const current = optimized[optimized.length - 1];
    const curLat = current.latitude ?? current.lat;
    const curLng = current.longitude ?? current.lng;

    let nearestIdx = 0;
    let nearestDist = Infinity;

    remaining.forEach((p, idx) => {
      const pLat = p.latitude ?? p.lat;
      const pLng = p.longitude ?? p.lng;
      if (pLat == null || pLng == null) return;

      const dist = haversineDistance(curLat, curLng, pLat, pLng);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestIdx = idx;
      }
    });

    optimized.push(remaining.splice(nearestIdx, 1)[0]);
  }

  const optimizedRoute = calculateRouteDistance(optimized);
  const improvement = originalRoute.totalKm > 0
    ? Math.round(((originalRoute.totalKm - optimizedRoute.totalKm) / originalRoute.totalKm) * 100)
    : 0;

  return {
    optimizedPlaces: optimized,
    ...optimizedRoute,
    originalTotalKm: originalRoute.totalKm,
    improvement: Math.max(0, improvement),
  };
}

module.exports = { haversineDistance, calculateRouteDistance, estimateTravelMinutes, optimizeRoute };
