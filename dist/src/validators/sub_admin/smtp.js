"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.testSmtpSchema = exports.upsertSmtpSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.upsertSmtpSchema = zod_1.default.object({
    body: zod_1.default.object({
        mail_host: zod_1.default
            .string({ required_error: "mail_host is required" })
            .trim()
            .min(1, "mail_host is required"),
        mail_port: zod_1.default.coerce
            .number({
            required_error: "mail_port is required",
            invalid_type_error: "mail_port must be a number",
        })
            .int("mail_port must be an integer")
            .min(1, "mail_port must be at least 1")
            .max(65535, "mail_port must be at most 65535"),
        mail_username: zod_1.default
            .string({ required_error: "mail_username is required" })
            .trim()
            .min(1, "mail_username is required"),
        mail_password: zod_1.default
            .string({ required_error: "mail_password is required" })
            .trim()
            .min(1, "mail_password is required"),
        mail_encryption: zod_1.default
            .string({ required_error: "mail_encryption is required" })
            .trim()
            .transform((val) => val.toLowerCase())
            .pipe(zod_1.default.enum(["ssl", "tls", "none"], {
            message: "mail_encryption must be ssl, tls, or none",
        })),
        mail_from_address: zod_1.default
            .string({ required_error: "mail_from_address is required" })
            .trim()
            .email("mail_from_address must be a valid email"),
        mail_from_name: zod_1.default
            .string({ required_error: "mail_from_name is required" })
            .trim()
            .min(1, "mail_from_name is required"),
    }),
});
exports.testSmtpSchema = zod_1.default.object({
    body: zod_1.default.object({
        email: zod_1.default
            .string({ required_error: "email is required" })
            .trim()
            .email("email must be a valid email"),
    }),
});
