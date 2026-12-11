/**
 * Prompt: follow-up message in the repair loop. Sent after the model's previous answer,
 * listing the exact validator errors.
 */
const MAX_ERRORS_LISTED = 25;

/** @param {{ message: string }[]} errors  validator errors */
function repairPrompt(errors) {
  const list = errors
    .slice(0, MAX_ERRORS_LISTED)
    .map((e, i) => `${i + 1}. ${e.message}`)
    .join("\n");
  return `Your JSON broke these rules:
${list}

Fix ONLY these problems and keep everything else the same. Reply with the complete corrected JSON in the same format.`;
}

module.exports = { repairPrompt };
