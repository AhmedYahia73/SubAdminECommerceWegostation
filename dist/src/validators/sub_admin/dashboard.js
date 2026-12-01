"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDashboardStatsQuerySchema = void 0;
const zod_1 = __importDefault(require("zod"));
const dateStringSchema = zod_1.default
    .string()
    .trim()
    .min(1)
    .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date/datetime format",
});
exports.getDashboardStatsQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        from: dateStringSchema.optional(),
        to: dateStringSchema.optional(),
        lang: zod_1.default.string().trim().min(1).optional(),
    }),
});
