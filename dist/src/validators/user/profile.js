"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateCustomerProfileSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const optionalPassword = zod_1.default.preprocess((val) => (val === "" || val === null ? undefined : val), zod_1.default.string().min(6, "Password must be at least 6 characters long").optional());
exports.updateCustomerProfileSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string().trim().min(1, "Name cannot be empty").optional(),
        phone: zod_1.default.string().trim().min(1, "Phone cannot be empty").optional(),
        email: zod_1.default.string().trim().email("Invalid email format").optional(),
        password: optionalPassword,
        image: zod_1.default.string().optional().nullable(),
    }),
});
