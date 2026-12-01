"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUpdateBoostaSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createUpdateBoostaSchema = zod_1.default.object({
    body: zod_1.default.object({
        api_key: zod_1.default
            .string({ required_error: "Bosta API key is required" })
            .trim()
            .min(1, "Bosta API key is required"),
        business_location_id: zod_1.default.string().trim().optional().nullable(),
        webhook_secret: zod_1.default.string().trim().optional().nullable(),
        environment: zod_1.default
            .enum(["Staging", "Live", "staging", "live"])
            .transform((val) => (val.toLowerCase() === "staging" ? "Staging" : "Live"))
            .optional(),
        status: zod_1.default
            .preprocess((val) => (typeof val === "string" ? val === "true" || val === "1" : val), zod_1.default.boolean())
            .default(true),
    }),
});
