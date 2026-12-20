"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateSupplierSchema = exports.createSupplierSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createSupplierSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1, "name is required").max(255),
        phone: zod_1.default.string().trim().min(1, "phone is required").max(50),
        companyName: zod_1.default.string().trim().max(255).optional().nullable(),
        email: zod_1.default.string().trim().email("Invalid email").max(255).optional().nullable(),
        address: zod_1.default.string().trim().max(255).optional().nullable(),
        country: zod_1.default.string().trim().max(100).optional().nullable(),
        city: zod_1.default.string().trim().max(100).optional().nullable(),
        debit: zod_1.default.number().min(0).optional(),
        credit: zod_1.default.number().min(0).optional(),
    })
        .strict(),
});
exports.updateSupplierSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255).optional(),
        phone: zod_1.default.string().trim().min(1).max(50).optional(),
        companyName: zod_1.default.string().trim().max(255).optional().nullable(),
        email: zod_1.default.string().trim().email("Invalid email").max(255).optional().nullable(),
        address: zod_1.default.string().trim().max(255).optional().nullable(),
        country: zod_1.default.string().trim().max(100).optional().nullable(),
        city: zod_1.default.string().trim().max(100).optional().nullable(),
    })
        .strict(),
});
