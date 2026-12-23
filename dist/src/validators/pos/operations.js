"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.posUpdateOnlineOrderStatusSchema = exports.posCreateWasteSchema = exports.posCreateExpenseSchema = exports.posCreateCustomerSchema = exports.posCreateReturnSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.posCreateReturnSchema = zod_1.default.object({
    body: zod_1.default.object({
        order_number: zod_1.default.string({ required_error: "order_number is required" }).trim().min(1),
        financialAccountId: zod_1.default.string({ required_error: "financialAccountId is required" }).uuid(),
        lines: zod_1.default
            .array(zod_1.default.object({
            orderProductId: zod_1.default.string().uuid(),
            quantity: zod_1.default.coerce.number().positive(),
            serials: zod_1.default.array(zod_1.default.string().trim().min(1)).optional().default([]),
        }))
            .min(1, "At least one return line is required"),
    }),
});
exports.posCreateCustomerSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string({ required_error: "name is required" }).trim().min(1),
        phone: zod_1.default.string({ required_error: "phone is required" }).trim().min(1),
        whats_app: zod_1.default.string().trim().nullable().optional(),
        email: zod_1.default.string().email().nullable().optional(),
        address: zod_1.default.string().trim().max(255).nullable().optional(),
        city_id: zod_1.default.string().uuid().nullable().optional(),
        groupId: zod_1.default.string().uuid().nullable().optional(),
        note: zod_1.default.string().trim().nullable().optional(),
    }),
});
exports.posCreateExpenseSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string({ required_error: "name is required" }).trim().min(1),
        nameAr: zod_1.default.string({ required_error: "nameAr is required" }).trim().min(1),
        expenseCategoryId: zod_1.default.string({ required_error: "expenseCategoryId is required" }).uuid(),
        amount: zod_1.default.coerce.number().positive("amount must be greater than 0"),
        financialAccountId: zod_1.default.string({ required_error: "financialAccountId is required" }).uuid(),
        note: zod_1.default.string().trim().nullable().optional(),
    }),
});
exports.posCreateWasteSchema = zod_1.default.object({
    body: zod_1.default.object({
        productId: zod_1.default.string({ required_error: "productId is required" }).uuid(),
        productValueId: zod_1.default.string().uuid().nullable().optional(),
        quantity: zod_1.default.coerce.number().positive("quantity must be greater than 0"),
        serials: zod_1.default.array(zod_1.default.string().trim().min(1)).optional().default([]),
        note: zod_1.default.string().trim().nullable().optional(),
    }),
});
exports.posUpdateOnlineOrderStatusSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string().uuid(),
    }),
    body: zod_1.default.object({
        status: zod_1.default.enum([
            "pending",
            "confirmed",
            "approve",
            "reject",
            "faild",
            "canceled",
            "returned",
            "out_for_deliver",
            "delivered",
        ]),
        reject_reason: zod_1.default.string().trim().nullable().optional(),
    }),
});
