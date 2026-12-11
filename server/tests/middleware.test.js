/**
 * Auth and trip-membership middleware: unit tests with mockSupabase req/res, plus a few
 * end-to-end requests through the real Express app (Supabase and OpenAI mocked).
 */
const { createFakeSupabase } = require("./helpers/fakeSupabase");

const mockSupabase = createFakeSupabase();
jest.mock("../config/supabaseClient", () => mockSupabase.client);

const request = require("supertest");
const { requireAuth } = require("../middleware/auth");
const { requireTripMember, requireTripAdmin, fromParam, fromBody } = require("../middleware/tripAccess");

const TRIP = "11111111-1111-4111-8111-111111111111";
const OTHER_TRIP = "22222222-2222-4222-8222-222222222222";
const users = {
  creator: { id: "u-creator", email: "creator@test.dev" },
  admin: { id: "u-admin", email: "admin@test.dev" },
  member: { id: "u-member", email: "member@test.dev" },
  outsider: { id: "u-outsider", email: "outsider@test.dev" },
};

function seed() {
  mockSupabase.state.error = null;
  mockSupabase.state.tokens = { "t-creator": users.creator, "t-admin": users.admin, "t-member": users.member, "t-outsider": users.outsider };
  mockSupabase.state.tables.trips = [
    { id: TRIP, title: "Goa", destination_city: "Goa", days: 3, budget: 9000, created_by: users.creator.id },
    { id: OTHER_TRIP, title: "Other", destination_city: "Goa", days: 2, budget: null, created_by: users.outsider.id },
  ];
  mockSupabase.state.tables.trip_members = [
    { trip_id: TRIP, user_id: users.admin.id, role: "admin" },
    { trip_id: TRIP, user_id: users.member.id, role: "member" },
    { trip_id: OTHER_TRIP, user_id: users.outsider.id, role: "admin" },
  ];
  mockSupabase.state.tables.expenses = [];
  mockSupabase.state.tables.users = [];
}

function mockRes() {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}

async function run(middleware, req) {
  const res = mockRes();
  const next = jest.fn();
  await middleware(req, res, next);
  return { res, next, status: res.status.mock.calls[0]?.[0] };
}

beforeEach(seed);

describe("requireAuth", () => {
  test("401 when the Authorization header is missing", async () => {
    const { status, next } = await run(requireAuth, { headers: {} });
    expect(status).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  test("401 when the scheme is not Bearer", async () => {
    const { status } = await run(requireAuth, { headers: { authorization: "Basic abc" } });
    expect(status).toBe(401);
  });

  test("401 when Supabase rejects the token", async () => {
    const { status } = await run(requireAuth, { headers: { authorization: "Bearer expired" } });
    expect(status).toBe(401);
  });

  test("401 (not 500) when the Supabase call throws", async () => {
    mockSupabase.client.auth.getUser.mockRejectedValueOnce(new Error("network down"));
    const { status } = await run(requireAuth, { headers: { authorization: "Bearer t-member" } });
    expect(status).toBe(401);
  });

  test("sets req.user and calls next for a valid token", async () => {
    const req = { headers: { authorization: "Bearer t-member" } };
    const { next, status } = await run(requireAuth, req);
    expect(status).toBeUndefined();
    expect(next).toHaveBeenCalled();
    expect(req.user).toEqual({ id: users.member.id, email: users.member.email });
  });
});

describe("requireTripMember", () => {
  const guard = requireTripMember(fromParam("tripId"));
  const asUser = (user, tripId = TRIP) => ({ params: { tripId }, user });

  test("403 for a user who is not in trip_members", async () => {
    const { status, next } = await run(guard, asUser(users.outsider));
    expect(status).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  test("allows a member and records their role", async () => {
    const req = asUser(users.member);
    const { next } = await run(guard, req);
    expect(next).toHaveBeenCalled();
    expect(req.trip).toEqual({ id: TRIP, role: "member" });
  });

  test("allows the creator even without a trip_members row", async () => {
    const req = asUser(users.creator);
    const { next } = await run(guard, req);
    expect(next).toHaveBeenCalled();
    expect(req.trip.role).toBe("admin");
  });

  test("404 for a trip that does not exist", async () => {
    const { status } = await run(guard, asUser(users.member, "33333333-3333-4333-8333-333333333333"));
    expect(status).toBe(404);
  });

  test("400 for a trip id that is not a UUID", async () => {
    const { status } = await run(guard, asUser(users.member, "not-a-uuid"));
    expect(status).toBe(400);
  });

  test("500 when the database fails", async () => {
    mockSupabase.state.error = new Error("db down");
    const { status } = await run(guard, asUser(users.member));
    expect(status).toBe(500);
  });

  test("can read the trip id from the body", async () => {
    const bodyGuard = requireTripMember(fromBody("trip_id"));
    const { status } = await run(bodyGuard, { body: { trip_id: TRIP }, user: users.outsider });
    expect(status).toBe(403);
  });
});

describe("requireTripAdmin", () => {
  const guard = requireTripAdmin(fromParam("id"));
  const asUser = (user) => ({ params: { id: TRIP }, user });

  test("403 for a regular member", async () => {
    expect((await run(guard, asUser(users.member))).status).toBe(403);
  });

  test("403 for a non-member", async () => {
    expect((await run(guard, asUser(users.outsider))).status).toBe(403);
  });

  test("allows a member with the admin role", async () => {
    expect((await run(guard, asUser(users.admin))).next).toHaveBeenCalled();
  });

  test("allows the trip creator", async () => {
    expect((await run(guard, asUser(users.creator))).next).toHaveBeenCalled();
  });
});

describe("through the Express app", () => {
  let app;
  beforeAll(() => {
    process.env.OPENAI_KEY = "test";
    app = require("../server");
  });
  const auth = (token) => ({ Authorization: `Bearer ${token}` });
  const validTrip = { title: "Goa trip", destination_city: "Goa", days: 4, budget: 12000 };

  test("health and public listings need no token", async () => {
    expect((await request(app).get("/api/health")).status).toBe(200);
    expect((await request(app).get("/api/places?city=Goa")).status).toBe(200);
    expect((await request(app).get("/api/hotels?city=Goa")).status).toBe(200);
  });

  test("protected routes return 401 without a token", async () => {
    expect((await request(app).get(`/api/votes/${TRIP}`)).status).toBe(401);
    expect((await request(app).put(`/api/trips/${TRIP}`).send(validTrip)).status).toBe(401);
    expect((await request(app).delete(`/api/trips/${TRIP}`)).status).toBe(401);
    expect((await request(app).post("/api/itinerary/generate").send({ trip_id: TRIP })).status).toBe(401);
  });

  test("a non-member gets 403 on another trip's data", async () => {
    const res = await request(app).get(`/api/expenses/split/${TRIP}`).set(auth("t-outsider"));
    expect(res.status).toBe(403);
  });

  test("a member can read the expense split", async () => {
    mockSupabase.state.tables.expenses = [{ trip_id: TRIP, amount: 90, paid_by: users.admin.id }];
    const res = await request(app).get(`/api/expenses/split/${TRIP}`).set(auth("t-member"));
    expect(res.status).toBe(200);
    expect(res.body.per_person).toBe(45);
  });

  test("only the admin or creator can edit a trip", async () => {
    expect((await request(app).put(`/api/trips/${TRIP}`).set(auth("t-member")).send(validTrip)).status).toBe(403);
    const ok = await request(app).put(`/api/trips/${TRIP}`).set(auth("t-admin")).send(validTrip);
    expect(ok.status).toBe(200);
    expect(ok.body.days).toBe(4);
  });

  test("trip edits are validated (days 1-14, positive budget)", async () => {
    const res = await request(app)
      .put(`/api/trips/${TRIP}`)
      .set(auth("t-admin"))
      .send({ ...validTrip, days: 15, budget: -1 });
    expect(res.status).toBe(400);
    expect(res.body.details.map((d) => d.path).sort()).toEqual(["budget", "days"]);
  });

  test("a member cannot delete the trip; the creator can, with one delete", async () => {
    expect((await request(app).delete(`/api/trips/${TRIP}`).set(auth("t-member"))).status).toBe(403);
    expect((await request(app).delete(`/api/trips/${TRIP}`).set(auth("t-creator"))).status).toBe(200);
    expect(mockSupabase.state.tables.trips.find((t) => t.id === TRIP)).toBeUndefined();
    // Child rows are left to ON DELETE CASCADE in Postgres, not deleted by the server.
    expect(mockSupabase.state.tables.trip_members.some((m) => m.trip_id === TRIP)).toBe(true);
  });

  test("itinerary requests are validated before any AI call", async () => {
    const res = await request(app)
      .post("/api/itinerary/generate")
      .set(auth("t-member"))
      .send({ trip_id: TRIP, preferences: "x".repeat(501) });
    expect(res.status).toBe(400);
  });
});
