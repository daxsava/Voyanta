const supabase = require("../config/supabaseClient");

/**
 * Requires a valid Supabase access token in "Authorization: Bearer <token>".
 * On success sets req.user = { id, email } and req.db (the client to query with).
 */
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Missing or malformed Authorization header" });
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }
    req.user = { id: data.user.id, email: data.user.email };
    // Database client for this request: the service-role client when configured,
    // otherwise one that runs as this user so RLS applies.
    req.db = supabase.usesServiceRole || typeof supabase.forUser !== "function" ? supabase : supabase.forUser(token);
    return next();
  } catch (err) {
    console.error("Auth check failed:", err.message);
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

module.exports = { requireAuth };
