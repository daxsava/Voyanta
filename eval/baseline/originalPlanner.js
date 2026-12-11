/**
 * BASELINE for the eval: the original single-shot itinerary generator, copied verbatim
 * from server/services/aiService.js at commit 1428db3 (before the validator + repair loop).
 * Only changes: the OpenAI client is passed in, token usage is returned, and a debug log
 * was removed. Same prompt, temperature 0.7, one call, no validation.
 */
const MODEL = "gpt-4o-mini";

/**
 * Safely parse JSON from OpenAI response — handles markdown fences,
 * trailing commas, and logs raw text on failure for debugging.
 */
function safeParseJSON(text, context = "") {
  // Strip markdown code fences
  let cleaned = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

  try {
    return JSON.parse(cleaned);
  } catch (firstErr) {

    // Try to extract JSON object from the text
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[0]);
      } catch (e) {
        // ignore
      }
    }

    throw new Error(`AI returned invalid JSON (${context}): ${firstErr.message}`);
  }
}

// ── Generate Itinerary ───────────────────────────────
async function generateItinerary(openai, { city, days, places, preferences, hotelLocation, hotels, budget }) {
  // Separate priority, hidden gems, and normal places
  const highPriority = places.filter(p => p.priority === "HIGH");
  const hiddenGems = places.filter(p => p.is_hidden_gem && p.priority !== "HIGH");
  const normalPlaces = places.filter(p => !p.is_hidden_gem && p.priority !== "HIGH");

  const formatPlace = (p) =>
    `- ${p.name} (id:${p.id}, ${p.category}${p.is_hidden_gem ? ', HIDDEN_GEM' : ''}) | Rating: ${p.rating} | ` +
    `Best: ${p.best_time_of_day} | Duration: ${p.average_visit_duration_hours}h | ` +
    `Lat: ${p.latitude}, Lng: ${p.longitude}` +
    (p.popularity ? ` | Popularity: ${p.popularity}/100` : '') +
    (p.vote_score ? ` | Votes: ${p.vote_score}` : "");

  const highBlock = highPriority.length > 0
    ? `## ⭐ PRIORITY Places (voted/wishlisted by the group — MUST include these)\n${highPriority.map(formatPlace).join("\n")}`
    : "## No priority places — use the best-rated places below.";

  const hiddenBlock = hiddenGems.length > 0
    ? `## 💎 HIDDEN GEMS (high rating, low popularity — local secrets!)\n${hiddenGems.map(formatPlace).join("\n")}`
    : "";

  const normalBlock = `## 📍 Other Available Places (use these to FILL remaining slots)\n${normalPlaces.map(formatPlace).join("\n")}`;

  // Hotel block for AI context
  const formatHotel = (h) =>
    `- ${h.name} (id:${h.id}) | Area: ${h.area} | Rating: ${h.rating}/5 | ` +
    `₹${h.price_per_night}/night (${h.price_category}) | ` +
    `Lat: ${h.latitude}, Lng: ${h.longitude} | ` +
    `Amenities: ${(h.amenities || []).join(", ")}`;

  const hotelBlock = hotels && hotels.length > 0
    ? `## 🏨 Available Hotels in ${city}\n${hotels.map(formatHotel).join("\n")}`
    : "";

  const prompt = `You are an expert travel planner. Create a ${days}-day itinerary for ${city}, India.

${highBlock}

${hiddenBlock}

${normalBlock}

${hotelBlock}

## IMPORTANT RULES
- You MUST fill ALL ${days} days with 3-5 places each. No day should be empty.
- PRIORITY places must be included first — schedule them on the best-suited days.
- FILL remaining slots in each day using other available places, choosing the highest-rated ones.
- Group nearby places on the same day to minimize travel distance.
- Respect each place's best_time_of_day (morning/afternoon/evening/night).
- Total visit duration per day should not exceed 12 hours.
- Order activities chronologically: morning → afternoon → evening → night.
- Do NOT invent new places. Only use places from the lists above.
${hiddenGems.length > 0 ? `- You MUST include exactly 1 HIDDEN GEM place in the itinerary. Pick the one that fits best geographically and thematically. Mark it with "is_hidden_gem": true in the output.` : ""}
${hotelLocation ? `- Hotel location: Lat ${hotelLocation.lat}, Lng ${hotelLocation.lng}. Minimize daily travel from hotel.` : ""}
${preferences ? `- User preferences: ${preferences}` : ""}
${budget ? `- Trip budget: ₹${budget}. Recommend hotels matching this budget level.` : ""}
${hotels && hotels.length > 0 ? `- Recommend TOP 3 best hotels from the hotel list above. Pick hotels that are:
  1. Close to the majority of itinerary locations (minimize travel)
  2. Highest rated in their price category
  3. Matching the trip budget if specified
  - Use ONLY hotels from the provided list. Do NOT invent hotels.` : ""}

## Output — ONLY valid JSON, no markdown fences
{
  "itinerary": {
    "day1": [
      { "place": "Name", "place_id": 1, "time_of_day": "morning", "duration_hours": 2, "notes": "tip", "is_hidden_gem": false }
    ],
    "day2": [...]
  },
  ${hotels && hotels.length > 0 ? `"hotel_recommendations": [
    {
      "hotel_id": 1,
      "name": "Hotel Name",
      "area": "Area Name",
      "rating": 4.5,
      "price_per_night": 5000,
      "price_category": "mid-range",
      "reason": "Brief reason why this hotel is recommended"
    }
  ],` : ""}
  "reasoning": "Brief explanation of grouping logic"
}`;

  const response = await openai.chat.completions.create({
    model: MODEL,
    messages: [{ role: "user", content: prompt }],
    temperature: 0.7,
    max_completion_tokens: 3000,
    response_format: { type: "json_object" },
  });

  const text = response.choices[0].message.content.trim();
  return { output: safeParseJSON(text, "generateItinerary"), usage: response.usage || {} };
}

module.exports = { generateItinerary };
