"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.posSetCartCustomerSchema = exports.posUpdateCartSchema = exports.posAddCartSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.posAddCartSchema = zod_1.default.object({
    body: zod_1.default.object({
        product_id: zod_1.default.string().uuid().nullable().optional(),
        bundle_id: zod_1.default.string().uuid().nullable().optional(),
        value_ids: zod_1.default.array(zod_1.default.string().uuid()).optional().default([]),
        quantity: zod_1.default.coerce.number().positive("quantity must be greater than 0"),
        unique_key: zod_1.default.string({ required_error: "unique_key is required" }).trim().min(1),
    }),
});
exports.posUpdateCartSchema = zod_1.default.object({
    params: zod_1.default.object({
        orderProductId: zod_1.default.string().uuid(),
    }),
    body: zod_1.default.object({
        unique_key: zod_1.default.string({ required_error: "unique_key is required" }).trim().min(1),
        quantity: zod_1.default.coerce.number().positive("quantity must be greater than 0"),
    }),
});
exports.posSetCartCustomerSchema = zod_1.default.object({
    body: zod_1.default.object({
        unique_key: zod_1.default.string({ required_error: "unique_key is required" }).trim().min(1),
        customer_id: zod_1.default.string().uuid().nullable(),
    }),
});
