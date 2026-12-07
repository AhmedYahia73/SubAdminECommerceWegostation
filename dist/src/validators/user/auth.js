"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.customerLoginSchema = exports.customerSignupSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.customerSignupSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string({ required_error: "Name is required" }).trim().min(1, "Name is required"),
        phone: zod_1.default.string({ required_error: "Phone is required" }).trim().min(1, "Phone is required"),
        whats_app: zod_1.default.string().trim().optional().nullable(),
        email: zod_1.default.string({ required_error: "Email is required" }).trim().email("Invalid email format"),
        password: zod_1.default
            .string({ required_error: "Password is required" })
            .min(6, "Password must be at least 6 characters long"),
        image: zod_1.default.string().optional().nullable(),
    }),
});
exports.customerLoginSchema = zod_1.default.object({
    body: zod_1.default.object({
        email: zod_1.default.string({ required_error: "Email is required" }).trim().email("Invalid email format"),
        password: zod_1.default.string({ required_error: "Password is required" }).min(1, "Password is required"),
    }),
});
