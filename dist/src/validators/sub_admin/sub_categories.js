"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.subCategoryIdParamSchema = exports.updateSubCategorySchema = exports.createSubCategorySchema = void 0;
const zod_1 = __importDefault(require("zod"));
const common_1 = require("./common");
exports.createSubCategorySchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.record(zod_1.default.string()).refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
            message: "At least the primary language name is required",
        }),
        category_id: zod_1.default.string({ required_error: "category_id is required" }).uuid("Invalid category_id"),
        order_number: common_1.optionalIntSchema,
        featured: common_1.booleanSchema,
        banner: zod_1.default.string().optional().nullable(),
        cover_image: zod_1.default.string().optional().nullable(),
    }),
});
exports.updateSubCategorySchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Sub-category ID is required" }).uuid("Invalid sub-category ID"),
    }),
    body: zod_1.default.object({
        name: zod_1.default.record(zod_1.default.string()).optional(),
        category_id: zod_1.default.string().uuid("Invalid category_id").optional(),
        order_number: common_1.optionalIntSchema,
        featured: common_1.booleanSchema,
        banner: zod_1.default.string().optional().nullable(),
        cover_image: zod_1.default.string().optional().nullable(),
    }),
});
exports.subCategoryIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Sub-category ID is required" }).uuid("Invalid sub-category ID"),
    }),
});
