"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createContactSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createContactSchema = zod_1.default.object({
    body: zod_1.default.object({
        f_name: zod_1.default
            .string({ required_error: "First name is required" })
            .trim()
            .min(1, "First name is required")
            .max(255, "First name must not exceed 255 characters"),
        l_name: zod_1.default
            .string({ required_error: "Last name is required" })
            .trim()
            .min(1, "Last name is required")
            .max(255, "Last name must not exceed 255 characters"),
        phone: zod_1.default
            .string({ required_error: "Phone is required" })
            .trim()
            .min(1, "Phone is required")
            .max(50, "Phone must not exceed 50 characters"),
        email: zod_1.default
            .string({ required_error: "Email is required" })
            .trim()
            .email("Invalid email address")
            .max(255, "Email must not exceed 255 characters"),
        title: zod_1.default
            .string({ required_error: "Title is required" })
            .trim()
            .min(1, "Title is required")
            .max(255, "Title must not exceed 255 characters"),
        message: zod_1.default
            .string({ required_error: "Message is required" })
            .trim()
            .min(1, "Message is required"),
    }),
});
