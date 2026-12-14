"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getProductStockListsQuerySchema = exports.getProductStockReportQuerySchema = exports.getSalesReportQuerySchema = exports.getPaymentMethodSalesReportQuerySchema = exports.getSalesProductVariantsReportQuerySchema = exports.getReportCategoriesSelectionQuerySchema = exports.getSalesProductReportQuerySchema = void 0;
const zod_1 = __importDefault(require("zod"));
const dateStringSchema = zod_1.default
    .string()
    .trim()
    .min(1)
    .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date/datetime format",
});
const requiredLangSchema = zod_1.default
    .string({ required_error: "lang is required" })
    .trim()
    .min(1, "lang is required");
const sortOrderSchema = zod_1.default.enum(["asc", "desc"]).optional();
exports.getSalesProductReportQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: requiredLangSchema,
        category_id: zod_1.default.string().uuid("Invalid category_id").optional(),
        from: dateStringSchema.optional(),
        to: dateStringSchema.optional(),
        order_quantity: sortOrderSchema,
        order_price: sortOrderSchema,
        page: zod_1.default.string().regex(/^\d+$/).optional(),
        limit: zod_1.default.string().regex(/^\d+$/).optional(),
    }),
});
exports.getReportCategoriesSelectionQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: requiredLangSchema,
    }),
});
exports.getSalesProductVariantsReportQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: requiredLangSchema,
        product_id: zod_1.default
            .string({ required_error: "product_id is required" })
            .trim()
            .uuid("Invalid product_id"),
        from: dateStringSchema.optional(),
        to: dateStringSchema.optional(),
    }),
});
exports.getPaymentMethodSalesReportQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: requiredLangSchema,
        from: dateStringSchema.optional(),
        to: dateStringSchema.optional(),
    }),
});
exports.getSalesReportQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: zod_1.default.string().trim().min(1).optional(),
        from: dateStringSchema.optional(),
        to: dateStringSchema.optional(),
    }),
});
exports.getProductStockReportQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: requiredLangSchema,
        category_id: zod_1.default.string().uuid("Invalid category_id").optional(),
        product_id: zod_1.default.string().uuid("Invalid product_id").optional(),
        page: zod_1.default.string().regex(/^\d+$/).optional(),
        limit: zod_1.default.string().regex(/^\d+$/).optional(),
    }),
});
exports.getProductStockListsQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: requiredLangSchema,
        category_id: zod_1.default.string().uuid("Invalid category_id").optional(),
    }),
});
