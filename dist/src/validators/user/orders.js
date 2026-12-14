"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateCustomerOrderSchema = exports.rateCustomerOrderSchema = exports.trackOrderSchema = exports.userOrderByIdSchema = exports.userOrdersQuerySchema = void 0;
const zod_1 = __importDefault(require("zod"));
const dateStringSchema = zod_1.default
    .string()
    .trim()
    .min(1)
    .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date/datetime format",
});
exports.userOrdersQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: zod_1.default.string().trim().min(1).optional(),
        page: zod_1.default.string().regex(/^\d+$/).optional(),
        limit: zod_1.default.string().regex(/^\d+$/).optional(),
        status: zod_1.default
            .enum(["pending", "approve", "reject", "canceled", "returned", "out_for_deliver", "delivered"])
            .optional(),
        date_from: dateStringSchema.optional(),
        date_to: dateStringSchema.optional(),
        search: zod_1.default.string().trim().optional(),
        payment_method: zod_1.default.string().trim().min(1).optional(),
        payment_method_id: zod_1.default.string().uuid("Invalid payment_method_id").optional(),
    }),
});
exports.userOrderByIdSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default
            .string({ required_error: "Order number or ID is required" })
            .trim()
            .min(1, "Order number or ID is required"),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().trim().min(1).optional(),
    }),
});
exports.trackOrderSchema = zod_1.default.object({
    params: zod_1.default.object({
        order_number: zod_1.default
            .string({ required_error: "order_number is required" })
            .trim()
            .min(1, "order_number is required"),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().trim().min(1).optional(),
    }),
});
exports.rateCustomerOrderSchema = zod_1.default.object({
    body: zod_1.default.object({
        order_id: zod_1.default.string({ required_error: "order_id is required" }).uuid("Invalid order_id"),
        rate: zod_1.default.coerce
            .number({ required_error: "rate is required", invalid_type_error: "rate must be a number" })
            .min(1, "rate must be between 1 and 5")
            .max(5, "rate must be between 1 and 5"),
        comment: zod_1.default.string().trim().optional().nullable(),
    }),
});
const optionalShipingPriceSchema = zod_1.default.preprocess((val) => {
    if (val === undefined || val === null || val === "")
        return val === "" ? null : val;
    if (typeof val === "string")
        return Number(val);
    return val;
}, zod_1.default.number({ invalid_type_error: "shiping_price must be a valid number" }).refine((v) => !Number.isNaN(v) && v >= 0, { message: "shiping_price must be a non-negative number" }).optional().nullable());
const editOrderItemSchema = zod_1.default
    .object({
    product_id: zod_1.default.string().uuid("Invalid product_id").optional(),
    bundle_id: zod_1.default.string().uuid("Invalid bundle_id").optional(),
    value_ids: zod_1.default.array(zod_1.default.string().uuid("Invalid value_id")).optional().default([]),
    quantity: zod_1.default.coerce
        .number({ invalid_type_error: "quantity must be a number" })
        .int("quantity must be an integer")
        .min(1, "quantity must be at least 1"),
})
    .refine((data) => Boolean(data.product_id) !== Boolean(data.bundle_id), {
    message: "Provide either product_id or bundle_id for each item",
});
exports.updateCustomerOrderSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default
            .string({ required_error: "Order number or ID is required" })
            .trim()
            .min(1, "Order number or ID is required"),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().trim().min(1).optional(),
    }),
    body: zod_1.default.object({
        status: zod_1.default.enum(["canceled"]).optional(),
        reject_reason: zod_1.default.string().trim().optional().nullable(),
        items: zod_1.default.array(editOrderItemSchema).min(1, "items must contain at least one item").optional(),
        address_id: zod_1.default.string().uuid("Invalid address_id").optional(),
        payment_method: zod_1.default.string().trim().min(1, "payment_method cannot be empty").optional(),
        payment_method_id: zod_1.default.string().uuid("Invalid payment_method_id").optional().nullable(),
        receipt: zod_1.default.string().trim().optional().nullable(),
        shiping: zod_1.default.union([zod_1.default.boolean(), zod_1.default.string(), zod_1.default.number()]).optional().nullable(),
        shiping_price: optionalShipingPriceSchema,
    }),
});
