"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updatePurchaseSchema = exports.createPurchaseSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const numVal = (schema) => zod_1.default.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v), schema);
const nullableNumVal = (schema) => zod_1.default.preprocess((v) => {
    if (v === "" || v === null)
        return null;
    if (typeof v === "string")
        return Number(v);
    return v;
}, schema.nullable().optional());
const lineSchema = zod_1.default.object({
    productId: zod_1.default.string().trim().min(1),
    productValueId: zod_1.default.string().trim().min(1).optional().nullable(),
    expiryDate: zod_1.default.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
    quantity: numVal(zod_1.default.number().gt(0)),
    serials: zod_1.default.array(zod_1.default.string()).optional(),
    cost: numVal(zod_1.default.number().min(0)),
    discount: numVal(zod_1.default.number().min(0)).optional(),
    tax: numVal(zod_1.default.number().min(0)).optional(),
});
const paymentSchema = zod_1.default.object({
    financialAccountId: zod_1.default.string().trim().min(1),
    amount: numVal(zod_1.default.number().gt(0)),
    date: zod_1.default.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
exports.createPurchaseSchema = zod_1.default.object({
    body: zod_1.default.object({
        warehouseId: zod_1.default.string().trim().min(1).optional().nullable(),
        branchId: zod_1.default.string().trim().min(1).optional().nullable(),
        supplierId: zod_1.default.string().trim().min(1),
        paymentType: zod_1.default.enum(["full", "partial", "later"]),
        generalTaxRate: nullableNumVal(zod_1.default.number().min(0).max(100)),
        generalDiscount: numVal(zod_1.default.number().min(0)).optional(),
        shippingCost: numVal(zod_1.default.number().min(0)).optional(),
        payments: zod_1.default.array(paymentSchema).default([]),
        lines: zod_1.default.array(lineSchema).min(1),
        receiptImage: zod_1.default.string().trim().optional().nullable(),
        note: zod_1.default.string().trim().optional().nullable(),
    }),
});
exports.updatePurchaseSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: exports.createPurchaseSchema.shape.body,
});
