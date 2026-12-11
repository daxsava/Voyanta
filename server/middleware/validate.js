/**
 * Validates req[source] against a Zod schema and replaces it with the parsed value.
 * Responds 400 with field-level errors on failure.
 */
function validate(schema, source = "body") {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      return res.status(400).json({
        error: "Invalid request",
        details: result.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      });
    }
    req[source] = result.data;
    return next();
  };
}

module.exports = { validate };
