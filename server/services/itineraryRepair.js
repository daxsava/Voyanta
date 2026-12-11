/**
 * Deterministic, code-side repair for itineraries that still fail validation after the
 * LLM repair loop. Fixes what can be fixed without a model:
 *   - drops unknown / wrong-city / duplicate places and invalid hotels
 *   - normalises day keys and day count
 *   - puts each stop in its best time slot and orders the day by time slot,
 *     then nearest-neighbour from the hotel (or the day's first stop)
 *   - adds missing group-priority places and a hidden gem where there is room
 *   - trims over-full / over-long days and tops up short days with nearby places
 * Every change is recorded in `fixes` so it can be surfaced as a warning.
 */
const {
  dayStats,
  coordsOf,
  SLOT_INDEX,
} = require("./itineraryValidator");
const { haversineDistance } = require("../utils/haversine");

const kmBetween = (a, b) => (a && b ? haversineDistance(a.lat, a.lng, b.lat, b.lng) : Infinity);

/**
 * Nearest-neighbour ordering. Starts from `start` ({lat,lng}) if given, else keeps the
 * first stop fixed. `getCoords(stop)` returns {lat,lng} or null; stops without coords go last.
 */
function nearestNeighbourOrder(stops, start, getCoords) {
  if (stops.length <= 1) return [...stops];
  const remaining = [...stops];
  const ordered = [];
  let cur = start || null;
  if (!cur) {
    const first = remaining.shift();
    ordered.push(first);
    cur = getCoords(first);
  }
  while (remaining.length) {
    let best = 0;
    let bestD = Infinity;
    remaining.forEach((s, i) => {
      const d = kmBetween(cur, getCoords(s));
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    const next = remaining.splice(best, 1)[0];
    ordered.push(next);
    cur = getCoords(next) || cur;
  }
  return ordered;
}

/** Orders a day: by time slot, and nearest-neighbour inside each slot, continuing from the previous stop. */
function orderDay(stops, start, getCoords) {
  const bySlot = new Map();
  for (const s of stops) {
    const slot = SLOT_INDEX[s.time_of_day] ?? 0;
    if (!bySlot.has(slot)) bySlot.set(slot, []);
    bySlot.get(slot).push(s);
  }
  const out = [];
  let cur = start || null;
  for (const slot of [...bySlot.keys()].sort((a, b) => a - b)) {
    const ordered = nearestNeighbourOrder(bySlot.get(slot), cur, getCoords);
    out.push(...ordered);
    const last = ordered[ordered.length - 1];
    cur = getCoords(last) || cur;
  }
  return out;
}

const centroid = (pts) =>
  pts.length ? { lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length, lng: pts.reduce((s, p) => s + p.lng, 0) / pts.length } : null;

function repairItinerary(raw, ctx) {
  const fixes = [];
  const place = (id) => ctx.placesById.get(Number(id));
  const placeCoords = (s) => coordsOf(place(s.place_id));
  const isPriority = (id) => ctx.priorityIds.has(Number(id));
  const isGem = (id) => ctx.gemIds.has(Number(id));
  const name = (id) => place(id)?.name || `place ${id}`;
  const toStop = (p, notes = "") => ({
    place: p.name,
    place_id: Number(p.id),
    time_of_day: p.best_time_of_day || "morning",
    duration_hours: Number(p.average_visit_duration_hours) || 2,
    notes,
    is_hidden_gem: !!p.is_hidden_gem,
  });

  // 1. Normalise day keys ("Day 1", "day_1" -> day1) and collect stops.
  const src = raw && typeof raw.itinerary === "object" && raw.itinerary ? raw.itinerary : {};
  const numbered = Object.entries(src)
    .map(([k, v]) => [Number(String(k).match(/\d+/)?.[0]), Array.isArray(v) ? v : []])
    .filter(([n]) => Number.isFinite(n))
    .sort((a, b) => a[0] - b[0]);

  let days = Array.from({ length: ctx.days }, () => []);
  const overflow = [];
  numbered.forEach(([, stops], i) => (i < ctx.days ? (days[i] = stops) : overflow.push(...stops)));
  if (numbered.length !== ctx.days) fixes.push(`Adjusted the plan to exactly ${ctx.days} days (the AI returned ${numbered.length}).`);

  // 2. Drop invalid and duplicate places.
  const used = new Set();
  days = days.map((stops, di) =>
    stops.filter((s) => {
      const id = Number(s?.place_id);
      if (!place(id)) {
        fixes.push(`Removed "${s?.place || id}" from day ${di + 1}: not a known place in this city.`);
        return false;
      }
      if (used.has(id)) {
        fixes.push(`Removed duplicate "${name(id)}" from day ${di + 1}.`);
        return false;
      }
      used.add(id);
      return true;
    })
  );
  // Overflow stops from extra days: keep only priority places, to re-insert below.
  const pending = overflow.filter((s) => place(s?.place_id) && !used.has(Number(s.place_id)) && isPriority(s.place_id));

  // 3. Canonical stop fields from the dataset; each stop in its best time slot.
  days = days.map((stops) =>
    stops.map((s) => {
      const p = place(s.place_id);
      return {
        place: p.name,
        place_id: Number(p.id),
        time_of_day: p.best_time_of_day || (SLOT_INDEX[s.time_of_day] != null ? s.time_of_day : "morning"),
        duration_hours: Number(p.average_visit_duration_hours) || Number(s.duration_hours) || 2,
        notes: typeof s.notes === "string" ? s.notes : "",
        is_hidden_gem: !!p.is_hidden_gem,
      };
    })
  );

  // 4. Hidden gems: keep at most one (group-priority gems are always kept).
  if (ctx.requireOneGem) {
    // A group-priority gem is (or will be, in step 6) in the plan, so it counts as the one gem.
    let keptGem =
      days.flat().some((s) => isGem(s.place_id) && isPriority(s.place_id)) ||
      (ctx.requirePriority && [...ctx.priorityIds].some(isGem));
    days = days.map((stops, di) =>
      stops.filter((s) => {
        if (!isGem(s.place_id) || isPriority(s.place_id)) return true;
        if (!keptGem) return (keptGem = true);
        fixes.push(`Removed extra hidden gem "${s.place}" from day ${di + 1} (only one is allowed).`);
        used.delete(s.place_id);
        return false;
      })
    );
  }

  // Helpers for insertion.
  const dropWeakest = (stops, di, reason) => {
    // lowest-rated stop that is not a group priority and not the only hidden gem
    let idx = -1;
    let worst = Infinity;
    stops.forEach((s, i) => {
      if (isPriority(s.place_id) || (ctx.requireOneGem && isGem(s.place_id))) return;
      const r = Number(place(s.place_id).rating) || 0;
      if (r < worst) {
        worst = r;
        idx = i;
      }
    });
    if (idx === -1) return false;
    const [removed] = stops.splice(idx, 1);
    used.delete(removed.place_id);
    fixes.push(`Removed "${removed.place}" from day ${di + 1} ${reason}.`);
    return true;
  };
  const dayCenter = (stops) => centroid(stops.map(placeCoords).filter(Boolean));
  const bestDayFor = (p) => {
    const pc = coordsOf(p);
    let best = -1;
    let bestScore = Infinity;
    days.forEach((stops, i) => {
      if (stops.length >= ctx.maxStops) return;
      const c = dayCenter(stops);
      // Empty days score 0 distance so they get filled first; ties -> fewer stops.
      const score = (c ? kmBetween(c, pc) : 0) + stops.length * 0.01;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    return best;
  };

  // 5. Trim over-full days: drop the weakest regular stops; if only group picks are left,
  //    take the one farthest from the rest out so step 6 re-places it on another day.
  days.forEach((stops, di) => {
    while (stops.length > ctx.maxStops) {
      if (dropWeakest(stops, di, `(day had more than ${ctx.maxStops} stops)`)) continue;
      const c = dayCenter(stops);
      let far = 0;
      stops.forEach((s, i) => {
        if (kmBetween(c, placeCoords(s)) > kmBetween(c, placeCoords(stops[far]))) far = i;
      });
      const [moved] = stops.splice(far, 1);
      used.delete(moved.place_id);
    }
  });

  // 6. Add missing group-priority places (from extra days or never scheduled).
  if (ctx.requirePriority) {
    const missing = [...ctx.priorityIds].filter((id) => !used.has(id));
    pending.forEach((s) => missing.includes(Number(s.place_id)) || missing.push(Number(s.place_id)));
    for (const id of missing) {
      const p = place(id);
      let di = bestDayFor(p);
      if (di === -1) {
        // every day is full: make room in the nearest day by dropping a non-priority stop
        const pc = coordsOf(p);
        const order = days
          .map((stops, i) => [i, kmBetween(dayCenter(stops), pc)])
          .sort((a, b) => a[1] - b[1]);
        for (const [i] of order) {
          if (dropWeakest(days[i], i, `to make room for the group's pick "${p.name}"`)) {
            di = i;
            break;
          }
        }
      }
      if (di === -1) continue;
      days[di].push(toStop(p, "Group favourite"));
      used.add(id);
      fixes.push(`Added the group's pick "${p.name}" to day ${di + 1}.`);
    }
  }

  // 7. Exactly one hidden gem: add the best-rated unused one if none.
  if (ctx.requireOneGem && !days.flat().some((s) => isGem(s.place_id))) {
    const gem = [...ctx.gemIds]
      .map(place)
      .filter((p) => p && !used.has(Number(p.id)))
      .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0))[0];
    const di = gem ? bestDayFor(gem) : -1;
    if (gem && di !== -1) {
      days[di].push(toStop(gem, "Hidden gem — a local favourite"));
      used.add(Number(gem.id));
      fixes.push(`Added hidden gem "${gem.name}" to day ${di + 1}.`);
    }
  }

  // 8. Top up short days with nearby unused places (no extra gems).
  const candidates = () =>
    [...ctx.placesById.values()].filter((p) => !used.has(Number(p.id)) && !(ctx.requireOneGem && isGem(p.id)));
  days.forEach((stops, di) => {
    while (stops.length < ctx.minStops) {
      const pool = candidates();
      if (!pool.length) break;
      const c = dayCenter(stops);
      pool.sort((a, b) =>
        c
          ? kmBetween(c, coordsOf(a)) - kmBetween(c, coordsOf(b))
          : (Number(b.rating) || 0) - (Number(a.rating) || 0)
      );
      const p = pool[0];
      stops.push(toStop(p));
      used.add(Number(p.id));
      fixes.push(`Added "${p.name}" to day ${di + 1} (day had fewer than ${ctx.minStops} stops).`);
    }
  });

  // 9. Hotels: keep valid, in-budget ones with canonical fields; replace the rest if possible.
  const recs = Array.isArray(raw?.hotel_recommendations) ? raw.hotel_recommendations : [];
  const inBudget = (h) => !ctx.budgetPerNight || Number(h.price_per_night) <= ctx.budgetPerNight;
  const hotelOut = [];
  const hotelUsed = new Set();
  for (const r of recs) {
    const h = ctx.hotelsById.get(Number(r?.hotel_id));
    if (!h) {
      fixes.push(`Removed hotel "${r?.name || r?.hotel_id}": not in the hotels list.`);
      continue;
    }
    if (!inBudget(h)) {
      fixes.push(`Removed hotel "${h.name}": ₹${h.price_per_night}/night is over the ₹${ctx.budgetPerNight}/night budget.`);
      continue;
    }
    if (hotelUsed.has(h.id)) continue;
    hotelUsed.add(h.id);
    hotelOut.push(hotelFields(h, r.reason));
  }
  const wanted = Math.min(recs.length, 3);
  if (hotelOut.length < wanted) {
    const center = centroid(days.flat().map(placeCoords).filter(Boolean));
    const extra = [...ctx.hotelsById.values()]
      .filter((h) => !hotelUsed.has(h.id) && inBudget(h))
      .sort((a, b) => kmBetween(center, coordsOf(a)) - kmBetween(center, coordsOf(b)) || b.rating - a.rating)
      .slice(0, wanted - hotelOut.length);
    extra.forEach((h) => {
      hotelOut.push(hotelFields(h, "Close to your itinerary and within budget."));
      fixes.push(`Recommended "${h.name}" instead (within budget, close to your stops).`);
    });
    if (recs.length && hotelOut.length === 0 && ctx.budgetPerNight) {
      fixes.push(`No listed hotel fits ₹${ctx.budgetPerNight}/night.`);
    }
  }

  // 10. Order each day (time slot, then nearest-neighbour from hotel / first stop).
  const hotel = ctx.hotelLocation; // null -> nearest-neighbour from the day's first stop
  const order = (stops) => orderDay(stops, hotel, placeCoords);
  let reordered = false;
  days = days.map((stops) => {
    const ordered = order(stops);
    if (ordered.some((s, i) => s !== stops[i])) reordered = true;
    return ordered;
  });
  if (reordered) fixes.push("Reordered stops by time of day and shortest route.");

  // 11. Local search for over-long days: move a stop to another day, swap stops between days,
  //     or replace an unprotected stop with a nearby unused place. Accept only improvements.
  const cost = (stops) => {
    const h = dayStats(stops, ctx, hotel).total_hours;
    return (
      Math.max(0, h - ctx.maxHoursPerDay) * 10 +
      Math.max(0, ctx.minStops - stops.length) * 20 +
      Math.max(0, stops.length - ctx.maxStops) * 20
    );
  };
  const protectedStop = (s) => isPriority(s.place_id) || (ctx.requireOneGem && isGem(s.place_id));
  for (let iter = 0; iter < 100; iter++) {
    const costs = days.map(cost);
    if (costs.every((c) => c === 0)) break;
    let best = null; // { delta, apply }
    const consider = (delta, apply) => {
      if (delta < -1e-6 && (!best || delta < best.delta)) best = { delta, apply };
    };
    days.forEach((A, i) => {
      if (costs[i] === 0) return; // only touch days that break a rule (and their partners)
      A.forEach((a, ai) => {
        const aOut = A.filter((_, k) => k !== ai);
        // move a -> day j
        days.forEach((B, j) => {
          if (j === i) return;
          const newA = order(aOut);
          const newB = order([...B, a]);
          consider(cost(newA) + cost(newB) - costs[i] - costs[j], () => {
            days[i] = newA;
            days[j] = newB;
            fixes.push(`Moved "${a.place}" from day ${i + 1} to day ${j + 1} to keep days under ${ctx.maxHoursPerDay} hours.`);
          });
          // swap a <-> b
          B.forEach((b, bi) => {
            const sA = order([...aOut, b]);
            const sB = order(B.map((x, k) => (k === bi ? a : x)));
            consider(cost(sA) + cost(sB) - costs[i] - costs[j], () => {
              days[i] = sA;
              days[j] = sB;
              fixes.push(`Swapped "${a.place}" (day ${i + 1}) with "${b.place}" (day ${j + 1}) to shorten travel.`);
            });
          });
        });
        // replace a with a nearby unused place
        if (!protectedStop(a)) {
          const c = dayCenter(aOut) || placeCoords(a);
          candidates()
            .sort((p, q) => kmBetween(c, coordsOf(p)) - kmBetween(c, coordsOf(q)))
            .slice(0, 8)
            .forEach((p) => {
              const rA = order([...aOut, toStop(p)]);
              consider(cost(rA) - costs[i], () => {
                days[i] = rA;
                used.delete(a.place_id);
                used.add(Number(p.id));
                fixes.push(`Swapped "${a.place}" for nearby "${p.name}" on day ${i + 1} to keep it under ${ctx.maxHoursPerDay} hours.`);
              });
            });
        }
        // drop a (only if the day keeps enough stops)
        if (!protectedStop(a) && aOut.length >= ctx.minStops) {
          const dA = order(aOut);
          consider(cost(dA) - costs[i], () => {
            days[i] = dA;
            used.delete(a.place_id);
            fixes.push(`Removed "${a.place}" from day ${i + 1} (day was over ${ctx.maxHoursPerDay} hours).`);
          });
        }
      });
    });
    if (!best) break;
    best.apply();
  }

  const itinerary = Object.fromEntries(days.map((stops, i) => [`day${i + 1}`, stops]));
  const output = {
    ...(raw && typeof raw === "object" ? raw : {}),
    itinerary,
    ...(recs.length || hotelOut.length ? { hotel_recommendations: hotelOut } : {}),
  };
  return { output, fixes };
}

function hotelFields(h, reason) {
  return {
    hotel_id: Number(h.id),
    name: h.name,
    area: h.area,
    rating: Number(h.rating),
    price_per_night: Number(h.price_per_night),
    price_category: h.price_category,
    reason: reason || "",
  };
}

/**
 * Canonicalise a valid itinerary for the client: names, durations, hidden-gem flags and
 * coordinates come from the dataset, hotel fields from the hotels table.
 */
function normalizeItinerary(output, ctx) {
  const itinerary = {};
  for (const [key, stops] of Object.entries(output.itinerary || {})) {
    itinerary[key] = stops.map((s) => {
      const p = ctx.placesById.get(Number(s.place_id));
      if (!p) return s;
      return {
        place: p.name,
        place_id: Number(p.id),
        time_of_day: s.time_of_day,
        duration_hours: Number(p.average_visit_duration_hours) || Number(s.duration_hours) || 2,
        notes: typeof s.notes === "string" ? s.notes : "",
        is_hidden_gem: !!p.is_hidden_gem,
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
      };
    });
  }
  const result = { ...output, itinerary };
  if (Array.isArray(output.hotel_recommendations)) {
    result.hotel_recommendations = output.hotel_recommendations.map((r) => {
      const h = ctx.hotelsById.get(Number(r.hotel_id));
      return h ? hotelFields(h, r.reason) : r;
    });
  }
  return result;
}

module.exports = { repairItinerary, normalizeItinerary, nearestNeighbourOrder, orderDay };
