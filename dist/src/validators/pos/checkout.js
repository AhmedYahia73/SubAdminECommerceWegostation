"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.posPayDueOrderSchema = exports.posCheckoutSchema = exports.posInstallmentPreviewSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const paymentLineSchema = zod_1.default.object({
    method: zod_1.default.enum(["cash", "visa"]),
    financialAccountId: zod_1.default.string().uuid(),
    amount: zod_1.default.coerce.number().positive("Payment amount must be greater than 0"),
});
const serialLineSchema = zod_1.default.object({
    orderProductId: zod_1.default.string().uuid(),
    serials: zod_1.default.array(zod_1.default.string().trim().min(1)),
});
exports.posInstallmentPreviewSchema = zod_1.default.object({
    body: zod_1.default.object({
        unique_key: zod_1.default.string({ required_error: "unique_key is required" }).trim().min(1),
        customer_id: zod_1.default.string({ required_error: "customer_id is required" }).uuid(),
        downPayment: zod_1.default.coerce.number().min(0),
        months: zod_1.default.coerce.number().int().min(1),
    }),
});
exports.posCheckoutSchema = zod_1.default.object({
    body: zod_1.default.object({
        unique_key: zod_1.default.string({ required_error: "unique_key is required" }).trim().min(1),
        paymentType: zod_1.default.enum(["full", "installment", "due"]),
        customer_id: zod_1.default.string().uuid().nullable().optional(),
        downPayment: zod_1.default.coerce.number().min(0).optional(),
        months: zod_1.default.coerce.number().int().min(1).optional(),
        payments: zod_1.default.array(paymentLineSchema).optional().default([]),
        serials: zod_1.default.array(serialLineSchema).optional().default([]),
    }),
});
exports.posPayDueOrderSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string().uuid(),
    }),
    body: zod_1.default.object({
        payments: zod_1.default.array(paymentLineSchema).min(1, "At least one payment line is required"),
    }),
});
