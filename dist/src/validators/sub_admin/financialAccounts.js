"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateFinancialAccountSchema = exports.createFinancialAccountSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const numFromForm = zod_1.default.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v), zod_1.default.number().min(0, "startCash must be 0 or more"));
exports.createFinancialAccountSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1, "name is required").max(255),
        nameAr: zod_1.default.string().trim().min(1, "nameAr is required").max(255),
        startCash: numFromForm,
        icon: zod_1.default.string().trim().optional().nullable(),
        status: zod_1.default.enum(["active", "inactive"]),
    })
        .strict(),
});
exports.updateFinancialAccountSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255).optional(),
        nameAr: zod_1.default.string().trim().min(1).max(255).optional(),
        startCash: numFromForm.optional(),
        icon: zod_1.default.string().trim().optional().nullable(),
        status: zod_1.default.enum(["active", "inactive"]).optional(),
    })
        .strict(),
});
