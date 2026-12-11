const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
require("dotenv").config(); // also check local .env in server/

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const { requireAuth } = require("./middleware/auth");
const { apiLimiter, aiLimiter } = require("./middleware/rateLimit");

const placesRoutes = require("./routes/places");
const itineraryRoutes = require("./routes/itinerary");
const votesRoutes = require("./routes/votes");
const expensesRoutes = require("./routes/expenses");
const membersRoutes = require("./routes/members");
const wishlistUsersRoutes = require("./routes/wishlistUsers");
const hotelsRoutes = require("./routes/hotels");
const tripsRoutes = require("./routes/trips");
const optimizeRoutes = require("./routes/optimize");

const app = express();
const PORT = process.env.PORT || 3001;
const isProd = process.env.NODE_ENV === "production";

// ── CORS: only the configured frontend(s) ────────────
const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

if (allowedOrigins.length === 0) {
  if (isProd) {
    console.error("FRONTEND_URL must be set in production. Refusing to start.");
    process.exit(1);
  }
  allowedOrigins.push("http://localhost:5173");
}

// ── Middleware ────────────────────────────────────────
// Number of proxy hops in front of the app (Railway edge = 1; Vercel rewrite -> Railway = 2),
// so req.ip is the real client IP for rate limiting.
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS) || 1);
app.use(helmet());
app.use(
  cors({
    origin: (origin, cb) => {
      // Allow same-origin / server-to-server requests (no Origin header).
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "200kb" }));

// ── Public routes ────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "Voyanta API" });
});

app.use("/api", apiLimiter);

// Public catalogue listings: GET /api/places, GET /api/hotels
const PUBLIC_GET_PATHS = new Set(["/places", "/hotels"]);
app.use("/api", (req, res, next) => {
  if (req.method === "GET" && PUBLIC_GET_PATHS.has(req.path.replace(/\/$/, ""))) return next();
  return requireAuth(req, res, next);
});

// Stricter limit on routes that call OpenAI (runs after auth so it can key by user).
app.use("/api/itinerary", aiLimiter);
app.use("/api/hotels/recommend", aiLimiter);

// ── Routes ───────────────────────────────────────────
app.use("/api/places", placesRoutes);
app.use("/api/itinerary", itineraryRoutes);
app.use("/api/votes", votesRoutes);
app.use("/api/expenses", expensesRoutes);
app.use("/api/members", membersRoutes);
app.use("/api/wishlist", wishlistUsersRoutes);
app.use("/api/hotels", hotelsRoutes);
app.use("/api/trips", tripsRoutes);
app.use("/api/optimize", optimizeRoutes);

// ── Error handler (e.g. malformed JSON) ──────────────
app.use((err, _req, res, _next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Malformed JSON body" });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "Request body too large" });
  console.error("Unhandled error:", err.message);
  res.status(500).json({ error: "Internal server error" });
});

// ── Start ────────────────────────────────────────────
if (require.main === module) {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Voyanta API running on port ${PORT}`);
  });
}

module.exports = app;
