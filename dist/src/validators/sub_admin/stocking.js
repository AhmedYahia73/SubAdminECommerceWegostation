"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.confirmStockingSchema = exports.previewStockingSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.previewStockingSchema = zod_1.default.object({
    body: zod_1.default.object({
        type: zod_1.default.enum(["full", "partial"]),
        branchId: zod_1.default.string().trim().min(1).optional().nullable(),
        warehouseId: zod_1.default.string().trim().min(1).optional().nullable(),
        productIds: zod_1.default.array(zod_1.default.string().trim().min(1)).optional(),
    }),
});
exports.confirmStockingSchema = zod_1.default.object({
    body: zod_1.default.object({
        type: zod_1.default.enum(["full", "partial"]),
        branchId: zod_1.default.string().trim().min(1).optional().nullable(),
        warehouseId: zod_1.default.string().trim().min(1).optional().nullable(),
        showedStock: zod_1.default.number().min(0).optional().nullable(),
        hideStock: zod_1.default.number().min(0).optional().nullable(),
        supplierId: zod_1.default.string().trim().min(1).optional().nullable(),
        lines: zod_1.default
            .array(zod_1.default.object({
            productId: zod_1.default.string().trim().min(1),
            productValueId: zod_1.default.string().trim().min(1).optional().nullable(),
            systemQty: zod_1.default.number().min(0),
            countedQty: zod_1.default.number().min(0),
            serials: zod_1.default.array(zod_1.default.string()).optional(),
            adjustment: zod_1.default.enum(["none", "purchase", "edit", "waste"]),
            note: zod_1.default.string().trim().optional().nullable(),
            cost: zod_1.default.number().min(0).optional().nullable(),
        }))
            .min(1),
    }),
});
