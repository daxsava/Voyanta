/**
 * Send a 500 without leaking internal error messages in production.
 * In development the message is included as `detail` to help debugging.
 */
function sendServerError(res, publicMessage, err) {
  const body = { error: publicMessage };
  if (process.env.NODE_ENV !== "production" && err?.message) body.detail = err.message;
  return res.status(500).json(body);
}

module.exports = { sendServerError };
