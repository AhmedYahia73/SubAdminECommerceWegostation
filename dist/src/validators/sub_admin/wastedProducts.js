"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateWasteSchema = exports.createWasteSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createWasteSchema = zod_1.default.object({
    body: zod_1.default.object({
        productId: zod_1.default.string().trim().min(1),
        productValueId: zod_1.default.string().trim().min(1).optional().nullable(),
        quantity: zod_1.default.number().gt(0),
        serials: zod_1.default.array(zod_1.default.string()).optional(),
        branchId: zod_1.default.string().trim().min(1).optional().nullable(),
        warehouseId: zod_1.default.string().trim().min(1).optional().nullable(),
        note: zod_1.default.string().trim().optional().nullable(),
    }),
});
exports.updateWasteSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: zod_1.default.object({
        productId: zod_1.default.string().trim().min(1).optional(),
        productValueId: zod_1.default.string().trim().min(1).optional().nullable(),
        quantity: zod_1.default.number().gt(0).optional(),
        serials: zod_1.default.array(zod_1.default.string()).optional(),
        branchId: zod_1.default.string().trim().min(1).optional().nullable(),
        warehouseId: zod_1.default.string().trim().min(1).optional().nullable(),
        note: zod_1.default.string().trim().optional().nullable(),
    }),
});
