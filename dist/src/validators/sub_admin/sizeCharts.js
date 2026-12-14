"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sizeChartIdParamSchema = exports.updateSizeChartSchema = exports.createSizeChartSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const fitTypeEnum = zod_1.default.enum(["slim", "regular", "relaxed", "oversized"]);
const stretchTypeEnum = zod_1.default.enum(["no_stretch", "slight_stretch", "medium_stretch", "high_stretch"]);
const combinationItemSchema = zod_1.default.object({
    size_value_id: zod_1.default.string().uuid("Invalid size_value_id"),
    measurement_point_id: zod_1.default.string().uuid("Invalid measurement_point_id"),
    cm_value: zod_1.default.string().max(50).optional().nullable(),
    inch_value: zod_1.default.string().max(50).optional().nullable(),
});
exports.createSizeChartSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default
            .record(zod_1.default.string())
            .refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
            message: "At least the primary language name is required",
        }),
        description: zod_1.default.record(zod_1.default.string()).optional().nullable(),
        images: zod_1.default.array(zod_1.default.string()).optional().nullable(),
        fit_type: fitTypeEnum.optional().nullable(),
        stretch_type: stretchTypeEnum.optional().nullable(),
        has_inches: zod_1.default.boolean().optional(),
        has_cm: zod_1.default.boolean().optional(),
        combinations: zod_1.default.array(combinationItemSchema).optional(),
    }),
});
exports.updateSizeChartSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Size chart ID is required" }).uuid("Invalid size chart ID"),
    }),
    body: zod_1.default.object({
        name: zod_1.default
            .record(zod_1.default.string())
            .refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
            message: "At least the primary language name is required",
        })
            .optional(),
        description: zod_1.default.record(zod_1.default.string()).optional().nullable(),
        images: zod_1.default.array(zod_1.default.string()).optional().nullable(),
        fit_type: fitTypeEnum.optional().nullable(),
        stretch_type: stretchTypeEnum.optional().nullable(),
        has_inches: zod_1.default.boolean().optional(),
        has_cm: zod_1.default.boolean().optional(),
        combinations: zod_1.default.array(combinationItemSchema).optional(),
    }),
});
exports.sizeChartIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Size chart ID is required" }).uuid("Invalid size chart ID"),
    }),
});
