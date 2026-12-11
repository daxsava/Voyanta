const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

const num = (v, fallback) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : fallback);
const WINDOW_MS = 15 * 60 * 1000;

// General API limit, per IP.
const apiLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: num(process.env.RATE_LIMIT_MAX, 100),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later." },
});

// Stricter limit for routes that call OpenAI. Keyed by user id (set by requireAuth),
// falling back to IP, so one account can't burn the budget from many IPs.
const aiLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: num(process.env.AI_RATE_LIMIT_MAX, 10),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip)),
  message: { error: "AI request limit reached. Please wait a few minutes and try again." },
});

module.exports = { apiLimiter, aiLimiter };
