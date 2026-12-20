"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateUnitSchema = exports.createUnitSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createUnitSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1, "name is required").max(255),
        nameAr: zod_1.default.string().trim().min(1, "nameAr is required").max(255),
        abbreviation: zod_1.default.string().trim().min(1, "abbreviation is required").max(50),
        baseUnitId: zod_1.default.string().trim().min(1).optional().nullable(),
        value: zod_1.default.number().gt(0).optional().nullable(),
        operator: zod_1.default.enum(["multiply", "divide"]).optional().nullable(),
        note: zod_1.default.string().trim().optional().nullable(),
    })
        .strict(),
});
exports.updateUnitSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255).optional(),
        nameAr: zod_1.default.string().trim().min(1).max(255).optional(),
        abbreviation: zod_1.default.string().trim().min(1).max(50).optional(),
        baseUnitId: zod_1.default.string().trim().min(1).optional().nullable(),
        value: zod_1.default.number().gt(0).optional().nullable(),
        operator: zod_1.default.enum(["multiply", "divide"]).optional().nullable(),
        note: zod_1.default.string().trim().optional().nullable(),
    })
        .strict(),
});
