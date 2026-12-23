"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.closeMainShiftSchema = exports.endPosShiftSchema = exports.startPosShiftSchema = exports.updatePosProfileSchema = exports.posLoginSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.posLoginSchema = zod_1.default.object({
    body: zod_1.default.object({
        phone: zod_1.default.string({ required_error: "Phone is required" }).trim().min(1),
        password: zod_1.default.string({ required_error: "Password is required" }).min(1),
    }),
});
exports.updatePosProfileSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string().trim().min(1).max(255).optional(),
        phone: zod_1.default.string().trim().min(1).max(50).optional(),
        currentPassword: zod_1.default.string().min(1).optional(),
        password: zod_1.default.string().min(6, "Password must be at least 6 characters").optional(),
    }),
});
exports.startPosShiftSchema = zod_1.default.object({
    body: zod_1.default.object({
        pointOfSaleId: zod_1.default.string({ required_error: "pointOfSaleId is required" }).uuid(),
        startingBalance: zod_1.default.coerce.number().min(0, "startingBalance must be 0 or more"),
    }),
});
exports.endPosShiftSchema = zod_1.default.object({
    body: zod_1.default.object({
        password: zod_1.default.string({ required_error: "password is required" }).min(1),
        cashCollected: zod_1.default.coerce.number().min(0, "cashCollected must be 0 or more"),
    }),
});
exports.closeMainShiftSchema = zod_1.default.object({
    body: zod_1.default.object({
        pointOfSaleId: zod_1.default.string().uuid().optional(),
    }),
});
