/**
 * All OpenAI prompts used by Voyanta.
 *
 * Bump PROMPT_VERSION whenever prompt text changes, and re-run `npm run eval` so
 * eval/results.md describes the prompts that are actually deployed.
 *
 * Changelog
 *   v2 (2026-12): system message + delimited user data; rules worded to match the
 *                 validator; repair-loop message; temperature 0.2. Eval: eval/results.md
 *   v1:           original hackathon prompt (kept for comparison in eval/baseline/)
 */
const PROMPT_VERSION = "v2";

module.exports = {
  PROMPT_VERSION,
  ...require("./generateItinerary"),
  ...require("./editItinerary"),
  ...require("./repairItinerary"),
  ...require("./recommendHotels"),
};
