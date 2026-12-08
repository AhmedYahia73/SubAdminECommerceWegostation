"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyCodeRateLimiter = exports.forgotPasswordRateLimiter = void 0;
const express_rate_limit_1 = __importStar(require("express-rate-limit"));
function buildScopedRateLimitKey(req) {
    const ip = (0, express_rate_limit_1.ipKeyGenerator)(req.ip || req.socket?.remoteAddress || "unknown");
    const subdomain = req.headers["x-subdomain"] || req.hostname || "";
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    return `${ip}:${subdomain}:${req.baseUrl}${req.path}:${email}`;
}
/**
 * Allows at most 3 forgot-password requests per 3 minutes.
 */
exports.forgotPasswordRateLimiter = (0, express_rate_limit_1.default)({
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
exports.verifyCodeRateLimiter = (0, express_rate_limit_1.default)({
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
