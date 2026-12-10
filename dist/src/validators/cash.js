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
exports.createCashSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default
            .string({ required_error: "Cash name is required" })
            .trim()
            .min(1, "Cash name cannot be empty"),
        status: booleanField,
        logo: optionalLogoField,
    }),
});
exports.updateCashSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default
            .string()
            .trim()
            .min(1, "Cash name cannot be empty")
            .optional(),
        status: booleanField,
        logo: optionalLogoField,
    }),
});
