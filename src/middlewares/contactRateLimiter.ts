import rateLimit, { ipKeyGenerator } from "express-rate-limit";

export const contactRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  limit: 3, // Max 3 contact messages per 5 minutes
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  keyGenerator: (req) => {
    const ip = ipKeyGenerator(req.ip || req.socket.remoteAddress || "unknown");
    const subdomain = (req.headers["x-subdomain"] as string) || req.hostname || "";
    return `${ip}:${subdomain}`;
  },
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: 429,
        message: "Too many contact messages sent. Please try again after 5 minutes.",
      },
    });
  },
});
