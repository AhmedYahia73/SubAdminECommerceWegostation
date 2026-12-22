"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateBranchSchema = exports.createBranchSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createBranchSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1, "name is required").max(255),
        nameAr: zod_1.default.string().trim().min(1, "nameAr is required").max(255),
        financialAccountIds: zod_1.default.array(zod_1.default.string().trim().min(1)),
        status: zod_1.default.enum(["active", "inactive"]),
        lat: zod_1.default.number().optional().nullable(),
        lng: zod_1.default.number().optional().nullable(),
        stock: zod_1.default.never().optional(),
        showedStock: zod_1.default.never().optional(),
        hideStock: zod_1.default.never().optional(),
    })
        .strict()
        .refine((d) => (d.lat == null && d.lng == null) || (d.lat != null && d.lng != null), { message: "Both lat and lng must be provided together, or neither" }),
});
exports.updateBranchSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255).optional(),
        nameAr: zod_1.default.string().trim().min(1).max(255).optional(),
        financialAccountIds: zod_1.default.array(zod_1.default.string().trim().min(1)).optional(),
        status: zod_1.default.enum(["active", "inactive"]).optional(),
        lat: zod_1.default.number().optional().nullable(),
        lng: zod_1.default.number().optional().nullable(),
    })
        .strict()
        .refine((d) => (d.lat === undefined && d.lng === undefined) ||
        (d.lat === null && d.lng === null) ||
        (typeof d.lat === "number" && typeof d.lng === "number"), { message: "Both lat and lng must be provided together, or neither" }),
});
