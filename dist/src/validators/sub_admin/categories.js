"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.categoryIdParamSchema = exports.updateCategorySchema = exports.createCategorySchema = void 0;
const zod_1 = __importDefault(require("zod"));
const common_1 = require("./common");
exports.createCategorySchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.record(zod_1.default.string()).refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
            message: "At least the primary language name is required",
        }),
        category_id: zod_1.default.string().uuid().optional().nullable(),
        order_number: common_1.optionalIntSchema,
        featured: common_1.booleanSchema,
        banner: zod_1.default.string().optional().nullable(),
        cover_image: zod_1.default.string().optional().nullable(),
        size_chart_id: zod_1.default.string().uuid("Invalid size chart ID").optional().nullable(),
    }).refine((data) => {
        // If category_id is provided, it must be a valid UUID (non-empty after trim)
        if (data.category_id !== null && data.category_id !== undefined) {
            return data.category_id.trim() !== "";
        }
        return true;
    }, {
        message: "category_id must be a valid UUID if provided",
        path: ["category_id"],
    }),
});
exports.updateCategorySchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Category ID is required" }).uuid("Invalid category ID"),
    }),
    body: zod_1.default.object({
        name: zod_1.default.record(zod_1.default.string()).optional(),
        category_id: zod_1.default.string().uuid().optional().nullable(),
        order_number: common_1.optionalIntSchema,
        featured: common_1.booleanSchema,
        banner: zod_1.default.string().optional().nullable(),
        cover_image: zod_1.default.string().optional().nullable(),
        size_chart_id: zod_1.default.string().uuid("Invalid size chart ID").optional().nullable(),
    }),
});
exports.categoryIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Category ID is required" }).uuid("Invalid category ID"),
    }),
});
