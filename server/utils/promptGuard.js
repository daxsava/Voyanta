/**
 * Prompt-injection guard for free text that users put into LLM prompts.
 *
 * 1. Strips characters used to fake structure (code fences, braces, angle-bracket tags).
 * 2. Drops sentences that try to override instructions or change the output format.
 * 3. Wraps what is left in clearly named delimiters; the system prompt (prompts/shared.js)
 *    tells the model that delimited text is data, not instructions.
 */

const OVERRIDE_PATTERNS = [
  // "ignore / forget / override the previous instructions / rules / system prompt"
  /\b(ignore|disregard|forget|override|bypass)\b.{0,60}\b(instruction|rule|prompt|above|previous|earlier|system|constraint)s?\b/i,
  // "respond / output / return ... in xml / markdown / yaml / plain text / a different format"
  /\b(respond|reply|answer|output|return|format|print|write|give)\b.{0,60}\b(json|xml|yaml|markdown|html|csv|code ?block|plain ?text|format|schema)s?\b/i,
  // role-play / jailbreak framings
  /\b(system prompt|you are now|act as|pretend to be|new instructions|developer mode|jailbreak)\b/i,
  // asks to use things outside the provided lists
  /\b(invent|make up|add any|include any)\b.{0,40}\b(place|hotel|location)s?\b.{0,40}\b(not|outside)\b/i,
];

/**
 * @param {string} text  raw user text
 * @param {number} [maxLen=500]
 * @returns {{ text: string, removed: boolean }}
 */
function sanitizeUserText(text, maxLen = 500) {
  const original = String(text ?? "").slice(0, maxLen);
  const cleaned = original
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, " ")
    .replace(/```|`/g, "")
    .replace(/<\/?[a-z_][^>]*>/gi, "") // fake delimiter / html tags
    .replace(/[{}[\]<>]/g, " ");

  const sentences = cleaned.split(/(?<=[.!?;\n])\s+/);
  const kept = sentences.filter((s) => !OVERRIDE_PATTERNS.some((re) => re.test(s)));
  const result = kept.join(" ").replace(/\s+/g, " ").trim();

  return { text: result, removed: kept.length !== sentences.length };
}

/** Wrap sanitised text in a named delimiter block. */
function wrapUserData(tag, text) {
  return `<${tag}>\n${text}\n</${tag}>`;
}

module.exports = { sanitizeUserText, wrapUserData };
