"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateRefundStatusSchema = exports.getRefundByIdSchema = exports.getRefundsQuerySchema = void 0;
const zod_1 = __importDefault(require("zod"));
const dateStringSchema = zod_1.default
    .string()
    .trim()
    .min(1)
    .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date/datetime format",
});
exports.getRefundsQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: zod_1.default.string().trim().min(1).optional(),
        page: zod_1.default.string().regex(/^\d+$/).optional(),
        limit: zod_1.default.string().regex(/^\d+$/).optional(),
        status: zod_1.default.enum(["pending", "approve", "reject"]).optional(),
        date_from: dateStringSchema.optional(),
        date_to: dateStringSchema.optional(),
        search: zod_1.default.string().trim().optional(),
        customer_id: zod_1.default.string().uuid("Invalid customer_id").optional(),
        order_id: zod_1.default.string().uuid("Invalid order_id").optional(),
    }),
});
exports.getRefundByIdSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Refund ID is required" }).uuid("Invalid refund ID"),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().trim().min(1).optional(),
    }),
});
exports.updateRefundStatusSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Refund ID is required" }).uuid("Invalid refund ID"),
    }),
    body: zod_1.default
        .object({
        status: zod_1.default.enum(["approve", "reject"], {
            required_error: "status is required",
        }),
        reject_reason: zod_1.default.string().trim().optional().nullable(),
    })
        .superRefine((data, ctx) => {
        if (data.status === "reject" &&
            (!data.reject_reason || data.reject_reason.trim().length === 0)) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                path: ["reject_reason"],
                message: "reject_reason is required when status is reject",
            });
        }
    }),
});
