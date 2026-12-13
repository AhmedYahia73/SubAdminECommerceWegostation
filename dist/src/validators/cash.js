"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateCashSchema = exports.createCashSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const booleanField = zod_1.default
    .preprocess((val) => {
    if (val === undefined || val === null || val === "")
        return undefined;
    if (typeof val === "string") {
        if (val === "true" || val === "1")
            return true;
        if (val === "false" || val === "0")
            return false;
    }
    return val;
}, zod_1.default.boolean())
    .optional();
const optionalLogoField = zod_1.default.preprocess((val) => {
    if (val === undefined || val === null || val === "")
        return undefined;
    if (typeof val === "string")
        return val.trim() || undefined;
    return val;
}, zod_1.default.string().min(1).optional());
const multilingualNameSchema = zod_1.default.preprocess((val) => {
    if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
            try {
                return JSON.parse(trimmed);
            }
            catch {
                return val;
            }
        }
    }
    return val;
}, zod_1.default.union([
    zod_1.default
        .string({ required_error: "Cash name is required" })
        .trim()
        .min(1, "Cash name cannot be empty")
        .transform((val) => ({ en: val, ar: val })),
    zod_1.default.record(zod_1.default.string(), zod_1.default.string()).refine((obj) => Object.keys(obj).length > 0 && Object.values(obj).some((v) => v.trim().length > 0), { message: "At least one language is required for cash name" }),
]));
exports.createCashSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: multilingualNameSchema,
        status: booleanField,
        logo: optionalLogoField,
    }),
});
exports.updateCashSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: multilingualNameSchema.optional(),
        status: booleanField,
        logo: optionalLogoField,
    }),
});
