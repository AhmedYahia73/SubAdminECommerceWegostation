"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMetaAdsInsightsSchema = exports.upsertMetaAdsSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const metaAdsService_1 = require("../../services/metaAdsService");
const dateStringRegex = /^\d{4}-\d{2}-\d{2}$/;
exports.upsertMetaAdsSchema = zod_1.default.object({
    body: zod_1.default.object({
        ad_account_id: zod_1.default
            .string({ required_error: "Meta Ad Account ID is required" })
            .trim()
            .min(1, "Meta Ad Account ID is required"),
        access_token: zod_1.default
            .string({ required_error: "Meta Access Token is required" })
            .trim()
            .min(1, "Meta Access Token is required"),
        app_id: zod_1.default.string().trim().optional().nullable(),
        app_secret: zod_1.default.string().trim().optional().nullable(),
        pixel_id: zod_1.default.string().trim().optional().nullable(),
        api_version: zod_1.default
            .string()
            .trim()
            .regex(/^v?\d+\.\d+$/, "api_version must be in format like v21.0")
            .optional(),
        status: zod_1.default
            .preprocess((val) => (typeof val === "string" ? val === "true" || val === "1" : val), zod_1.default.boolean())
            .optional(),
    }),
});
exports.getMetaAdsInsightsSchema = zod_1.default.object({
    query: zod_1.default
        .object({
        date_preset: zod_1.default.enum(metaAdsService_1.META_DATE_PRESETS).optional(),
        since: zod_1.default
            .string()
            .trim()
            .regex(dateStringRegex, "since must be in YYYY-MM-DD format")
            .optional(),
        until: zod_1.default
            .string()
            .trim()
            .regex(dateStringRegex, "until must be in YYYY-MM-DD format")
            .optional(),
        level: zod_1.default.enum(["account", "campaign", "adset", "ad"]).optional(),
        time_increment: zod_1.default.string().trim().min(1).max(20).optional(),
        conversion_action: zod_1.default.string().trim().min(1).max(100).optional(),
    })
        .refine((q) => (q.since && q.until) || (!q.since && !q.until), {
        message: "Both since and until must be provided together",
        path: ["since"],
    })
        .refine((q) => !q.since || !q.until || q.since <= q.until, {
        message: "since date must be earlier than or equal to until date",
        path: ["until"],
    }),
});
