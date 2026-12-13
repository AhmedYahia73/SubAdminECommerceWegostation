"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserRefundByIdSchema = exports.getUserRefundsQuerySchema = exports.createUserRefundSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const refundProductItemSchema = zod_1.default
    .object({
    product_id: zod_1.default.string().uuid("Invalid product_id").optional().nullable(),
    bundle_id: zod_1.default.string().uuid("Invalid bundle_id").optional().nullable(),
    values_ids: zod_1.default.array(zod_1.default.string().uuid("Invalid value_id")).default([]),
    quantity: zod_1.default.coerce.number().int().min(1, "quantity must be at least 1").default(1),
})
    .superRefine((item, ctx) => {
    const hasProduct = Boolean(item.product_id);
    const hasBundle = Boolean(item.bundle_id);
    if (!hasProduct && !hasBundle) {
        ctx.addIssue({
            code: zod_1.default.ZodIssueCode.custom,
            path: ["product_id"],
            message: "product_id is required when bundle_id is null",
        });
        ctx.addIssue({
            code: zod_1.default.ZodIssueCode.custom,
            path: ["bundle_id"],
            message: "bundle_id is required when product_id is null",
        });
    }
    else if (hasProduct && hasBundle) {
        ctx.addIssue({
            code: zod_1.default.ZodIssueCode.custom,
            path: ["bundle_id"],
            message: "Provide either product_id or bundle_id, not both",
        });
    }
});
exports.createUserRefundSchema = zod_1.default.object({
    body: zod_1.default.object({
        order_id: zod_1.default
            .string({ required_error: "order_id is required" })
            .uuid("Invalid order_id"),
        reasons: zod_1.default
            .string({ required_error: "reasons is required" })
            .trim()
            .min(1, "reasons is required"),
        refundProduct: zod_1.default
            .array(refundProductItemSchema, {
            required_error: "refundProduct is required",
        })
            .min(1, "At least one product or bundle is required"),
    }),
});
exports.getUserRefundsQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: zod_1.default.string().trim().min(1).optional(),
        page: zod_1.default.string().regex(/^\d+$/).optional(),
        limit: zod_1.default.string().regex(/^\d+$/).optional(),
        status: zod_1.default.enum(["pending", "approve", "reject"]).optional(),
        order_id: zod_1.default.string().uuid("Invalid order_id").optional(),
    }),
});
exports.getUserRefundByIdSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Refund ID is required" }).uuid("Invalid refund ID"),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().trim().min(1).optional(),
    }),
});
