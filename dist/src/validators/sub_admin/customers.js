"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.customerIdParamSchema = exports.updateCustomerSchema = exports.createCustomerSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createCustomerSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string({ required_error: "Name is required" }).min(1, "Name is required"),
        phone: zod_1.default.string({ required_error: "Phone is required" }).min(1, "Phone is required"),
        whats_app: zod_1.default.string().trim().optional().nullable(),
        email: zod_1.default.string().email("Invalid email").optional().nullable(),
        address: zod_1.default.string().trim().max(255).optional().nullable(),
        city_id: zod_1.default.string().trim().min(1).max(36).optional().nullable(),
        note: zod_1.default.string().trim().optional().nullable(),
        groupId: zod_1.default.string().trim().min(1).optional().nullable(),
        order_num: zod_1.default.coerce.number().int().optional(),
        order_sum: zod_1.default.coerce.number().int().optional(),
        allowDue: zod_1.default.boolean().optional(),
        allowInstallment: zod_1.default.boolean().optional(),
        image: zod_1.default.string().optional().nullable(),
        password: zod_1.default.string().min(6, "Password must be at least 6 characters long").optional().nullable(),
    }),
});
exports.updateCustomerSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Customer ID is required" }).uuid("Invalid customer ID"),
    }),
    body: zod_1.default.object({
        name: zod_1.default.string().min(1).optional(),
        phone: zod_1.default.string().min(1).optional(),
        whats_app: zod_1.default.string().trim().optional().nullable(),
        email: zod_1.default.string().email("Invalid email").optional().nullable(),
        address: zod_1.default.string().trim().max(255).optional().nullable(),
        city_id: zod_1.default.string().trim().min(1).max(36).optional().nullable(),
        note: zod_1.default.string().trim().optional().nullable(),
        groupId: zod_1.default.string().trim().min(1).optional().nullable(),
        order_num: zod_1.default.coerce.number().int().optional(),
        order_sum: zod_1.default.coerce.number().int().optional(),
        allowDue: zod_1.default.boolean().optional(),
        allowInstallment: zod_1.default.boolean().optional(),
        image: zod_1.default.string().optional().nullable(),
        password: zod_1.default.string().min(6).optional().nullable(),
    }),
});
exports.customerIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Customer ID is required" }).uuid("Invalid customer ID"),
    }),
});
