"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.measurementPointIdParamSchema = exports.updateMeasurementPointSchema = exports.createMeasurementPointSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createMeasurementPointSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default
            .record(zod_1.default.string())
            .refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
            message: "At least the primary language name is required",
        }),
    }),
});
exports.updateMeasurementPointSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Measurement point ID is required" }).uuid("Invalid measurement point ID"),
    }),
    body: zod_1.default.object({
        name: zod_1.default
            .record(zod_1.default.string())
            .refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
            message: "At least the primary language name is required",
        })
            .optional(),
    }),
});
exports.measurementPointIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Measurement point ID is required" }).uuid("Invalid measurement point ID"),
    }),
});
