/**
 * Minimal in-memory stand-in for the Supabase client used by the server.
 * Supports the query-builder calls the code uses: select / eq / in / order / limit /
 * update / delete / single, awaited as a promise of { data, error }.
 */
function createFakeSupabase() {
  const state = {
    tokens: {}, // access token -> user
    tables: { trips: [], trip_members: [], places: [], votes: [], wishlist: [], hotels: [], users: [], expenses: [] },
    error: null, // set to force every query to fail
  };

  function query(table) {
    const filters = [];
    let op = "select";
    let patch = null;
    const builder = {
      select: () => builder,
      order: () => builder,
      limit: () => builder,
      single: () => builder,
      eq: (col, val) => (filters.push((r) => r[col] === val), builder),
      in: (col, vals) => (filters.push((r) => vals.includes(r[col])), builder),
      update: (p) => ((op = "update"), (patch = p), builder),
      delete: () => ((op = "delete"), builder),
      then: (resolve, reject) => {
        if (state.error) return Promise.resolve({ data: null, error: state.error }).then(resolve, reject);
        const rows = state.tables[table] || [];
        const match = rows.filter((r) => filters.every((f) => f(r)));
        let data = match;
        if (op === "delete") {
          state.tables[table] = rows.filter((r) => !match.includes(r));
        } else if (op === "update") {
          match.forEach((r) => Object.assign(r, patch));
          data = match[0] || null;
        }
        return Promise.resolve({ data, error: null }).then(resolve, reject);
      },
    };
    return builder;
  }

  const client = {
    from: query,
    auth: {
      getUser: jest.fn(async (token) => {
        const user = state.tokens[token];
        return user ? { data: { user }, error: null } : { data: { user: null }, error: new Error("invalid JWT") };
      }),
    },
  };
  return { client, state };
}

module.exports = { createFakeSupabase };
