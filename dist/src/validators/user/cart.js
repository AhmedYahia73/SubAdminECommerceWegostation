"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cartItemIdParamSchema = exports.updateCartItemSchema = exports.addToCartSchema = exports.getCartSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.getCartSchema = zod_1.default.object({
    query: zod_1.default.object({
        unique_key: zod_1.default.string().min(1, "unique_key cannot be empty").optional(),
        lang: zod_1.default.string().min(1).optional(),
    }),
});
exports.addToCartSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        product_id: zod_1.default.string().uuid("Invalid product ID").optional(),
        bundle_id: zod_1.default.string().uuid("Invalid bundle ID").optional(),
        value_ids: zod_1.default.array(zod_1.default.string().uuid("Invalid value ID")).optional().default([]),
        quantity: zod_1.default.number().int().min(1, "Quantity must be at least 1").optional().default(1),
        unique_key: zod_1.default.string().min(1, "unique_key cannot be empty").optional(),
    })
        .refine((data) => Boolean(data.product_id) !== Boolean(data.bundle_id), {
        message: "Provide either product_id or bundle_id",
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().min(1).optional(),
    }),
});
exports.updateCartItemSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Cart item ID is required" }).uuid("Invalid cart item ID"),
    }),
    body: zod_1.default
        .object({
        quantity: zod_1.default.number().int().min(1, "Quantity must be at least 1").optional(),
        value_ids: zod_1.default.array(zod_1.default.string().uuid("Invalid value ID")).optional(),
        unique_key: zod_1.default.string().min(1, "unique_key cannot be empty").optional(),
    })
        .refine((data) => data.quantity !== undefined || data.value_ids !== undefined, {
        message: "At least quantity or value_ids must be provided",
    }),
    query: zod_1.default.object({
        unique_key: zod_1.default.string().min(1, "unique_key cannot be empty").optional(),
        lang: zod_1.default.string().min(1).optional(),
    }),
});
exports.cartItemIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Cart item ID is required" }).uuid("Invalid cart item ID"),
    }),
    query: zod_1.default.object({
        unique_key: zod_1.default.string().min(1, "unique_key cannot be empty").optional(),
        lang: zod_1.default.string().min(1).optional(),
    }),
});
