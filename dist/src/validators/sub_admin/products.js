"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.importProductsSchema = exports.productCategoryIdParamSchema = exports.productIdParamSchema = exports.updateProductSchema = exports.createProductSchema = exports.variantItemSchema = exports.priceTierItemSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const common_1 = require("./common");
const nonNegativeIntSchema = zod_1.default.preprocess((val) => (typeof val === "string" && val.trim() !== "" ? Number(val) : val), zod_1.default.number().int().min(0));
const booleanSchema = zod_1.default.preprocess((val) => {
    if (typeof val === "string") {
        if (val === "true" || val === "1")
            return true;
        if (val === "false" || val === "0")
            return false;
    }
    return val;
}, zod_1.default.boolean());
const nullableIntSchema = zod_1.default.preprocess((val) => {
    if (val === "" || val === undefined)
        return val === "" ? null : undefined;
    if (typeof val === "string")
        return Number(val);
    return val;
}, zod_1.default.number().int().nullable().optional());
const stockStatusEnum = zod_1.default.enum(["show", "hide", "specific"]);
function validateSpecificStock(data, ctx) {
    if (data.stock_status === "specific") {
        if (data.specific_stock === undefined || data.specific_stock === null || data.specific_stock <= 0) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                path: ["specific_stock"],
                message: "specific_stock is required and must be greater than 0 when stock_status is specific",
            });
        }
    }
}
exports.priceTierItemSchema = zod_1.default.object({
    id: zod_1.default.string().uuid().optional(),
    quantity: nonNegativeIntSchema.refine((q) => q >= 1, {
        message: "Tier quantity must be at least 1",
    }),
    price: zod_1.default.union([zod_1.default.number().min(0), zod_1.default.string().regex(/^\d+(\.\d{1,2})?$/)]),
});
function hasDuplicateTierQuantities(tiers) {
    if (!tiers || tiers.length === 0)
        return false;
    const seen = new Set();
    for (const t of tiers) {
        if (seen.has(t.quantity))
            return true;
        seen.add(t.quantity);
    }
    return false;
}
const priceTiersArraySchema = zod_1.default
    .array(exports.priceTierItemSchema)
    .optional()
    .refine((tiers) => !hasDuplicateTierQuantities(tiers), {
    message: "Duplicate quantity found in price_tiers",
});
const valueIdItemSchema = zod_1.default.union([
    zod_1.default.string().min(1, "Value ID cannot be empty"),
    zod_1.default.object({ id: zod_1.default.string().min(1, "Value ID cannot be empty") }).passthrough(),
]);
exports.variantItemSchema = zod_1.default.object({
    id: zod_1.default.string().uuid().optional(),
    value_ids: zod_1.default.array(valueIdItemSchema).min(1, "At least one value ID is required"),
    sku: zod_1.default.string().optional().nullable(),
    scan_code: zod_1.default.string().optional().nullable(),
    quantity: zod_1.default
        .preprocess((val) => (typeof val === "string" && val.trim() !== "" ? Number(val) : val), zod_1.default.number().int())
        .default(1),
    price: zod_1.default.union([zod_1.default.number(), zod_1.default.string().regex(/^\d+(\.\d{1,2})?$/)]).default(0),
    image: zod_1.default.string().optional().nullable(),
    price_tiers: priceTiersArraySchema,
});
exports.createProductSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.record(zod_1.default.string()).refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, { message: "At least the primary language name is required" }),
        description: zod_1.default.record(zod_1.default.string()).optional().nullable(),
        category_id: zod_1.default.string({ required_error: "Category ID is required" }).uuid("Invalid category ID"),
        sub_category_id: zod_1.default.string().uuid("Invalid sub category ID").optional().nullable(),
        brand_id: zod_1.default.string().uuid("Invalid brand ID").optional().nullable(),
        discount_id: zod_1.default.string().uuid("Invalid discount ID").optional().nullable(),
        flash_discount_id: zod_1.default.string().uuid("Invalid flash discount ID").optional().nullable(),
        tax_id: zod_1.default.string().uuid("Invalid tax ID").optional().nullable(),
        custom_label_id: zod_1.default.string().uuid("Invalid custom label ID").optional().nullable(),
        warrantly_id: zod_1.default.string().uuid("Invalid warranty ID").optional().nullable(),
        warrantly_note: zod_1.default.string().optional().nullable(),
        size_chart_id: zod_1.default.string().uuid("Invalid size chart ID").optional().nullable(),
        today_deal: booleanSchema.optional(),
        free_shipping: booleanSchema.optional(),
        shipping_days: common_1.optionalIntSchema,
        stock: nonNegativeIntSchema.default(0),
        price: zod_1.default.union([zod_1.default.number().min(0), zod_1.default.string().regex(/^\d+(\.\d{1,2})?$/)]).default(0),
        published: booleanSchema.optional(),
        is_featured: booleanSchema.optional(),
        recomm_products_ids: zod_1.default.array(zod_1.default.string().uuid("Invalid recommended product ID")).optional().nullable(),
        related_stock: booleanSchema.optional(),
        stock_status: stockStatusEnum.optional(),
        specific_stock: nullableIntSchema,
        code: zod_1.default.string().trim().max(100).optional().nullable(),
        scanCode: zod_1.default.string().trim().max(100).optional().nullable(),
        unitId: zod_1.default.string().uuid("Invalid unit ID").optional().nullable(),
        hasSerial: booleanSchema.optional(),
        alertStock: zod_1.default
            .preprocess((v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v), zod_1.default.number().min(0))
            .optional(),
        alertExpiryDateByDays: nullableIntSchema,
        visibility: zod_1.default.enum(["all", "pos", "online"]).optional(),
        image: zod_1.default.string({ required_error: "Main product image is required" }).min(1, "Main product image is required"),
        gallery: zod_1.default.array(zod_1.default.string()).optional().nullable(),
        price_tiers: priceTiersArraySchema,
        product_values: zod_1.default.array(exports.variantItemSchema).optional(),
    }).superRefine(validateSpecificStock),
});
exports.updateProductSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
    }),
    body: zod_1.default.object({
        name: zod_1.default.record(zod_1.default.string()).optional(),
        description: zod_1.default.record(zod_1.default.string()).optional().nullable(),
        category_id: zod_1.default.string().uuid("Invalid category ID").optional(),
        sub_category_id: zod_1.default.string().uuid("Invalid sub category ID").optional().nullable(),
        brand_id: zod_1.default.string().uuid("Invalid brand ID").optional().nullable(),
        discount_id: zod_1.default.string().uuid("Invalid discount ID").optional().nullable(),
        flash_discount_id: zod_1.default.string().uuid("Invalid flash discount ID").optional().nullable(),
        tax_id: zod_1.default.string().uuid("Invalid tax ID").optional().nullable(),
        custom_label_id: zod_1.default.string().uuid("Invalid custom label ID").optional().nullable(),
        warrantly_id: zod_1.default.string().uuid("Invalid warranty ID").optional().nullable(),
        warrantly_note: zod_1.default.string().optional().nullable(),
        size_chart_id: zod_1.default.string().uuid("Invalid size chart ID").optional().nullable(),
        today_deal: booleanSchema.optional(),
        free_shipping: booleanSchema.optional(),
        shipping_days: common_1.optionalIntSchema,
        stock: nonNegativeIntSchema.optional(),
        price: zod_1.default.union([zod_1.default.number().min(0), zod_1.default.string().regex(/^\d+(\.\d{1,2})?$/)]).optional(),
        published: booleanSchema.optional(),
        is_featured: booleanSchema.optional(),
        recomm_products_ids: zod_1.default.array(zod_1.default.string().uuid("Invalid recommended product ID")).optional().nullable(),
        related_stock: booleanSchema.optional(),
        stock_status: stockStatusEnum.optional(),
        specific_stock: nullableIntSchema,
        code: zod_1.default.string().trim().max(100).optional().nullable(),
        scanCode: zod_1.default.string().trim().max(100).optional().nullable(),
        unitId: zod_1.default.string().uuid("Invalid unit ID").optional().nullable(),
        hasSerial: booleanSchema.optional(),
        alertStock: zod_1.default
            .preprocess((v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v), zod_1.default.number().min(0))
            .optional(),
        alertExpiryDateByDays: nullableIntSchema,
        visibility: zod_1.default.enum(["all", "pos", "online"]).optional(),
        image: zod_1.default.string().optional(),
        gallery: zod_1.default.array(zod_1.default.string()).optional().nullable(),
        price_tiers: priceTiersArraySchema,
        product_values: zod_1.default.array(exports.variantItemSchema).optional(),
    }).superRefine(validateSpecificStock),
});
exports.productIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
    }),
});
exports.productCategoryIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        category_id: zod_1.default.string({ required_error: "Category ID is required" }).uuid("Invalid category ID"),
    }),
});
exports.importProductsSchema = zod_1.default.object({
    query: zod_1.default.object({
        mode: zod_1.default.enum(["validate", "commit"]).optional(),
    }),
});
