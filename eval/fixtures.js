/**
 * Offline copy of the planner's data, read from the repo's own seed files so the eval
 * doesn't need Supabase:
 *   - places: data/places_dataset.json
 *   - popularity + hidden gems + hotels: database/migration_hotels_and_fixes.sql
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

function loadFixtures() {
  const places = JSON.parse(fs.readFileSync(path.join(ROOT, "data/places_dataset.json"), "utf8"));
  const sql = fs.readFileSync(path.join(ROOT, "database/migration_hotels_and_fixes.sql"), "utf8");

  const popularity = new Map();
  for (const m of sql.matchAll(/UPDATE places SET popularity = (\d+) WHERE id = (\d+)/g)) {
    popularity.set(Number(m[2]), Number(m[1]));
  }

  const gemBlock = sql.match(/SET is_hidden_gem = true WHERE id IN \(([\s\S]*?)\);/);
  if (!gemBlock) throw new Error("Could not find hidden gems in migration SQL");
  const gemIds = new Set(
    gemBlock[1]
      .split("\n")
      .map((l) => l.replace(/--.*$/, "").trim())
      .join(" ")
      .split(/[,\s]+/)
      .filter(Boolean)
      .map(Number)
  );

  for (const p of places) {
    p.popularity = popularity.get(p.id) ?? 50;
    p.is_hidden_gem = gemIds.has(p.id);
  }

  // Hotels: SERIAL ids follow insert order.
  const hotels = [];
  const tupleRe =
    /\('((?:[^']|'')*)', '(\w+)', '((?:[^']|'')*)', ([\d.]+), ([\d.]+), ([\d.]+), (\d+), '([\w-]+)',\s*ARRAY\[([^\]]*)\], '((?:[^']|'')*)'\)/g;
  for (const m of sql.matchAll(tupleRe)) {
    hotels.push({
      id: hotels.length + 1,
      name: m[1].replace(/''/g, "'"),
      city: m[2],
      area: m[3].replace(/''/g, "'"),
      latitude: Number(m[4]),
      longitude: Number(m[5]),
      rating: Number(m[6]),
      price_per_night: Number(m[7]),
      price_category: m[8],
      amenities: m[9].split(",").map((a) => a.trim().replace(/'/g, "")).filter(Boolean),
      description: m[10].replace(/''/g, "'"),
    });
  }
  if (hotels.length === 0) throw new Error("Could not parse hotels from migration SQL");

  const allPlaceCities = new Map(places.map((p) => [Number(p.id), p.city]));
  return { places, hotels, allPlaceCities };
}

module.exports = { loadFixtures };
