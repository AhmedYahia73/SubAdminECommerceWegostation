import rateLimit, { ipKeyGenerator } from "express-rate-limit";

function buildScopedRateLimitKey(req: any): string {
  const ip = ipKeyGenerator(req.ip || req.socket?.remoteAddress || "unknown");
  const subdomain = (req.headers["x-subdomain"] as string) || req.hostname || "";
  const email =
    typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  return `${ip}:${subdomain}:${req.baseUrl}${req.path}:${email}`;
}

/**
 * Allows at most 3 forgot-password requests per 3 minutes.
 */
export const forgotPasswordRateLimiter = rateLimit({
  windowMs: 3 * 60 * 1000, // 3 minutes
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  keyGenerator: buildScopedRateLimitKey,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: 429,
        message: "Too many password reset requests. Please try again after 3 minutes.",
      },
    });
  },
});

/**
 * Allows at most 3 code-verification (test code) requests per 3 minutes.
 */
export const verifyCodeRateLimiter = rateLimit({
  windowMs: 3 * 60 * 1000, // 3 minutes
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
  keyGenerator: buildScopedRateLimitKey,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: 429,
        message: "Too many code verification attempts. Please try again after 3 minutes.",
      },
    });
  },
});
