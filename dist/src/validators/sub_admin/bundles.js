"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.bundleIdParamSchema = exports.updateBundleSchema = exports.createBundleSchema = exports.bundleItemSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const booleanSchema = zod_1.default.preprocess((val) => {
    if (typeof val === "string") {
        if (val === "true" || val === "1")
            return true;
        if (val === "false" || val === "0")
            return false;
    }
    return val;
}, zod_1.default.boolean());
const priceSchema = zod_1.default.union([
    zod_1.default.number().min(0, "Price must be non-negative"),
    zod_1.default.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid price format"),
]);
exports.bundleItemSchema = zod_1.default.object({
    product_id: zod_1.default.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
    values_ids: zod_1.default
        .array(zod_1.default.string().uuid("Invalid value ID"))
        .optional()
        .nullable()
        .transform((val) => val ?? []),
});
exports.createBundleSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.record(zod_1.default.string()).refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, { message: "At least the primary language name is required" }),
        description: zod_1.default.record(zod_1.default.string()).optional().nullable(),
        image: zod_1.default.string({ required_error: "Main bundle image is required" }).min(1, "Main bundle image is required"),
        gallery: zod_1.default.array(zod_1.default.string()).optional().nullable(),
        price: priceSchema.default(0),
        status: booleanSchema.optional().default(true),
        tax_id: zod_1.default.string().uuid("Invalid tax ID").optional().nullable(),
        bundle_items: zod_1.default.array(exports.bundleItemSchema).optional(),
    }),
});
exports.updateBundleSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Bundle ID is required" }).uuid("Invalid bundle ID"),
    }),
    body: zod_1.default.object({
        name: zod_1.default
            .record(zod_1.default.string())
            .refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, { message: "At least the primary language name is required" })
            .optional(),
        description: zod_1.default.record(zod_1.default.string()).optional().nullable(),
        image: zod_1.default.string().min(1, "Main bundle image cannot be empty").optional(),
        gallery: zod_1.default.array(zod_1.default.string()).optional().nullable(),
        price: priceSchema.optional(),
        status: booleanSchema.optional(),
        tax_id: zod_1.default.string().uuid("Invalid tax ID").optional().nullable(),
        bundle_items: zod_1.default.array(exports.bundleItemSchema).optional(),
    }),
});
exports.bundleIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Bundle ID is required" }).uuid("Invalid bundle ID"),
    }),
});
