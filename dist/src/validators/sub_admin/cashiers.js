"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateCashierSchema = exports.createCashierSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const boolFromForm = zod_1.default.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), zod_1.default.boolean());
exports.createCashierSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255),
        phone: zod_1.default.string().trim().min(1).max(50),
        password: zod_1.default.string().min(4).max(255),
        docImage: zod_1.default.union([zod_1.default.array(zod_1.default.string()), zod_1.default.string()]).optional().nullable(),
        shiftId: zod_1.default.string().trim().min(1).optional().nullable(),
        isManager: boolFromForm,
        reportAccess: zod_1.default.enum(["full", "partial", "none"]),
        status: zod_1.default.enum(["active", "inactive"]).optional(),
    })
        .strict(),
});
exports.updateCashierSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255).optional(),
        phone: zod_1.default.string().trim().min(1).max(50).optional(),
        password: zod_1.default.string().min(4).max(255).optional(),
        docImage: zod_1.default.union([zod_1.default.array(zod_1.default.string()), zod_1.default.string()]).optional().nullable(),
        shiftId: zod_1.default.string().trim().min(1).optional().nullable(),
        isManager: boolFromForm.optional(),
        reportAccess: zod_1.default.enum(["full", "partial", "none"]).optional(),
        status: zod_1.default.enum(["active", "inactive"]).optional(),
    })
        .strict(),
});
