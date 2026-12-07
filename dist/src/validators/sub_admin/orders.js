"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateOrderShippingStatusSchema = exports.updateOrderStatusSchema = exports.getOrderByIdSchema = exports.getOrderListsQuerySchema = exports.getOrdersByStatusQuerySchema = exports.getOrdersQuerySchema = void 0;
const zod_1 = __importDefault(require("zod"));
const orders_1 = require("../../models/tenant/orders");
const dateStringSchema = zod_1.default
    .string()
    .trim()
    .min(1)
    .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date/datetime format",
});
const orderFilterFields = {
    lang: zod_1.default
        .string({ required_error: "lang is required" })
        .trim()
        .min(1, "lang is required"),
    page: zod_1.default.string().regex(/^\d+$/).optional(),
    limit: zod_1.default.string().regex(/^\d+$/).optional(),
    date_from: dateStringSchema.optional(),
    date_to: dateStringSchema.optional(),
    search: zod_1.default.string().trim().optional(),
    customer_id: zod_1.default.string().uuid("Invalid customer_id").optional(),
    payment_method: zod_1.default.string().trim().min(1).optional(),
    payment_method_id: zod_1.default.string().uuid("Invalid payment_method_id").optional(),
};
exports.getOrdersQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        ...orderFilterFields,
        status: zod_1.default
            .enum(["pending", "confirmed", "approve", "reject", "canceled", "returned", "out_for_deliver", "delivered"])
            .optional(),
    }),
});
exports.getOrdersByStatusQuerySchema = zod_1.default.object({
    query: zod_1.default.object(orderFilterFields),
});
exports.getOrderListsQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: zod_1.default.string().trim().min(1).optional(),
    }),
});
exports.getOrderByIdSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Order ID is required" }).uuid("Invalid order ID"),
    }),
    query: zod_1.default.object({
        lang: zod_1.default
            .string({ required_error: "lang is required" })
            .trim()
            .min(1, "lang is required"),
    }),
});
exports.updateOrderStatusSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Order ID is required" }).uuid("Invalid order ID"),
    }),
    body: zod_1.default
        .object({
        status: zod_1.default.enum(["pending", "confirmed", "approve", "reject", "faild", "canceled", "returned", "out_for_deliver", "delivered"], {
            required_error: "status is required",
        }),
        reject_reason: zod_1.default.string().trim().optional().nullable(),
    })
        .superRefine((data, ctx) => {
        if ((data.status === "canceled" || data.status === "reject") &&
            (!data.reject_reason || data.reject_reason.trim().length === 0)) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                path: ["reject_reason"],
                message: "reject_reason is required when status is canceled or reject",
            });
        }
    }),
});
exports.updateOrderShippingStatusSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Order ID is required" }).uuid("Invalid order ID"),
    }),
    body: zod_1.default.object({
        shiping_status: zod_1.default.enum(orders_1.BOOSTA_SHIPPING_STATUSES, {
            required_error: "shiping_status is required",
        }),
    }),
});
