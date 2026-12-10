"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.upsertGoogleAnalyticsSchema = exports.upsertTiktokPixelSchema = exports.upsertFacebookPixelSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.upsertFacebookPixelSchema = zod_1.default.object({
    body: zod_1.default.object({
        pixel_id: zod_1.default
            .string({ required_error: "pixel_id is required" })
            .trim()
            .min(1, "pixel_id is required"),
        status: zod_1.default.boolean().optional(),
    }),
});
exports.upsertTiktokPixelSchema = zod_1.default.object({
    body: zod_1.default.object({
        pixel_id: zod_1.default
            .string({ required_error: "pixel_id is required" })
            .trim()
            .min(1, "pixel_id is required"),
        access_token: zod_1.default.string().trim().nullable().optional(),
        status: zod_1.default.boolean().optional(),
    }),
});
exports.upsertGoogleAnalyticsSchema = zod_1.default.object({
    body: zod_1.default.object({
        tracking_id: zod_1.default
            .string({ required_error: "tracking_id is required" })
            .trim()
            .min(1, "tracking_id is required"),
        analytics_property_id: zod_1.default
            .string({ required_error: "analytics_property_id is required" })
            .trim()
            .min(1, "analytics_property_id is required"),
        status: zod_1.default.boolean().optional(),
    }),
});
