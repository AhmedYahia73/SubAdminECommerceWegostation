"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.userProductSizeChartSchema = exports.userProductReviewSchema = exports.userProductUpsalingSchema = exports.userProductVariantSchema = exports.userProductsByDiscountSchema = exports.userProductsByBrandSchema = exports.userProductIdParamSchema = exports.userProductsQuerySchema = exports.userLangQuerySchema = exports.userPaginationQuerySchema = void 0;
const zod_1 = __importDefault(require("zod"));
const paginationFields = {
    page: zod_1.default.string().regex(/^\d+$/).optional(),
    limit: zod_1.default.string().regex(/^\d+$/).optional(),
    lang: zod_1.default.string().min(1).optional(),
    search: zod_1.default.string().optional(),
};
exports.userPaginationQuerySchema = zod_1.default.object({
    query: zod_1.default.object(paginationFields),
});
exports.userLangQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: zod_1.default.string().min(1).optional(),
    }),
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
exports.userProductsByDiscountSchema = zod_1.default.object({
    params: zod_1.default.object({
        discount_id: zod_1.default.string({ required_error: "Discount ID is required" }).uuid("Invalid discount ID"),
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
exports.userProductUpsalingSchema = zod_1.default.object({
    params: zod_1.default.object({
        product_id: zod_1.default.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().min(1).optional(),
    }),
});
exports.userProductReviewSchema = zod_1.default.object({
    body: zod_1.default.object({
        product_id: zod_1.default.string({ required_error: "product_id is required" }).uuid("Invalid product_id"),
        rate: zod_1.default.coerce
            .number({ required_error: "rate is required", invalid_type_error: "rate must be a number" })
            .min(1, "rate must be between 1 and 5")
            .max(5, "rate must be between 1 and 5"),
    }),
});
exports.userProductSizeChartSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().min(1).optional(),
        only_available: zod_1.default.enum(["true", "false"]).optional(),
    }),
});
