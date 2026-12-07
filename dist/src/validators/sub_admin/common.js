"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.bulkDeleteSchema = exports.optionalIntSchema = exports.booleanSchema = void 0;
exports.createApplyToProductsSchema = createApplyToProductsSchema;
exports.createApplyToCategoriesSchema = createApplyToCategoriesSchema;
const zod_1 = __importDefault(require("zod"));
exports.booleanSchema = zod_1.default.preprocess((val) => {
    if (typeof val === "string") {
        const lower = val.trim().toLowerCase();
        if (lower === "true" || lower === "1")
            return true;
        if (lower === "false" || lower === "0")
            return false;
    }
    return val;
}, zod_1.default.boolean({ required_error: "Boolean value is required", invalid_type_error: "Value must be a boolean" }));
exports.optionalIntSchema = zod_1.default.preprocess((val) => (val === "" || val === null || val === undefined ? undefined : val), zod_1.default.coerce.number().int().optional());
exports.bulkDeleteSchema = zod_1.default.object({
    body: zod_1.default.object({
        ids: zod_1.default
            .array(zod_1.default.string({ required_error: "ID must be a string" }).min(1, "ID cannot be empty"), { required_error: "Array of IDs is required" })
            .min(1, "At least one ID must be provided"),
        delete_children: exports.booleanSchema.optional(),
        delete_childreen: exports.booleanSchema.optional(),
    }),
    query: zod_1.default
        .object({
        delete_children: exports.booleanSchema.optional(),
        delete_childreen: exports.booleanSchema.optional(),
    })
        .optional(),
});
function createApplyToProductsSchema(idField, label) {
    return zod_1.default.object({
        body: zod_1.default.object({
            [idField]: zod_1.default
                .string({ required_error: `${label} ID is required` })
                .uuid(`Invalid ${label.toLowerCase()} ID`),
            product_ids: zod_1.default
                .array(zod_1.default.string({ required_error: "Product ID must be a string" }).uuid("Invalid product ID"), { required_error: "product_ids array is required" })
                .min(1, "At least one product ID must be provided"),
        }),
    });
}
function createApplyToCategoriesSchema(idField, label) {
    return zod_1.default.object({
        body: zod_1.default.object({
            [idField]: zod_1.default
                .string({ required_error: `${label} ID is required` })
                .uuid(`Invalid ${label.toLowerCase()} ID`),
            category_ids: zod_1.default
                .array(zod_1.default.string({ required_error: "Category ID must be a string" }).uuid("Invalid category ID"), { required_error: "category_ids array is required" })
                .min(1, "At least one category ID must be provided"),
        }),
    });
}
