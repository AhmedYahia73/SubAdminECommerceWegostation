"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateExpenseSchema = exports.createExpenseSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createExpenseSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255),
        nameAr: zod_1.default.string().trim().min(1).max(255),
        expenseCategoryId: zod_1.default.string().trim().min(1),
        amount: zod_1.default.number().gt(0),
        pointOfSaleId: zod_1.default.string().trim().min(1),
        cashierShiftId: zod_1.default.string().trim().min(1),
        cashierId: zod_1.default.string().trim().min(1),
        financialAccountId: zod_1.default.string().trim().min(1),
        note: zod_1.default.string().trim().optional().nullable(),
    })
        .strict(),
});
exports.updateExpenseSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255).optional(),
        nameAr: zod_1.default.string().trim().min(1).max(255).optional(),
        expenseCategoryId: zod_1.default.string().trim().min(1).optional(),
        amount: zod_1.default.number().gt(0).optional(),
        pointOfSaleId: zod_1.default.string().trim().min(1).optional(),
        cashierShiftId: zod_1.default.string().trim().min(1).optional(),
        cashierId: zod_1.default.string().trim().min(1).optional(),
        financialAccountId: zod_1.default.string().trim().min(1).optional(),
        note: zod_1.default.string().trim().optional().nullable(),
    })
        .strict(),
});
