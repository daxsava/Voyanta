const { createClient } = require("@supabase/supabase-js");

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.SUPABASE_KEY;

// With a service role key the server bypasses RLS and access is enforced by
// our middleware. Without one, requests run as the signed-in user (see forUser),
// so Supabase's RLS policies decide what each request can read or change.
const supabase = createClient(url, serviceKey || anonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

supabase.usesServiceRole = Boolean(serviceKey);

/** A client that acts as the user who owns `accessToken` (RLS applies). */
supabase.forUser = (accessToken) =>
  createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

module.exports = supabase;
