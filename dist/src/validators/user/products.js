"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.userProductVariantSchema = exports.userProductsByBrandSchema = exports.userProductIdParamSchema = exports.userProductsQuerySchema = exports.userPaginationQuerySchema = void 0;
const zod_1 = __importDefault(require("zod"));
const paginationFields = {
    page: zod_1.default.string().regex(/^\d+$/).optional(),
    limit: zod_1.default.string().regex(/^\d+$/).optional(),
    lang: zod_1.default.string().min(1).optional(),
};
exports.userPaginationQuerySchema = zod_1.default.object({
    query: zod_1.default.object(paginationFields),
});
exports.userProductsQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        ...paginationFields,
        category_id: zod_1.default.string().uuid("Invalid category ID").optional(),
    }),
});
exports.userProductIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().min(1).optional(),
    }),
});
exports.userProductsByBrandSchema = zod_1.default.object({
    params: zod_1.default.object({
        brand_id: zod_1.default.string({ required_error: "Brand ID is required" }).uuid("Invalid brand ID"),
    }),
    query: zod_1.default.object(paginationFields),
});
exports.userProductVariantSchema = zod_1.default.object({
    body: zod_1.default.object({
        product_id: zod_1.default.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
        value_ids: zod_1.default
            .array(zod_1.default.string().uuid("Invalid value ID"), {
            required_error: "value_ids array is required",
        })
            .min(1, "At least one value ID is required"),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().min(1).optional(),
    }),
});
