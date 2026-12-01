"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUpgradeOrderSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const nullableUuidSchema = zod_1.default.preprocess((val) => {
    if (val === undefined || val === null)
        return null;
    if (typeof val === "string" && val.trim() === "")
        return null;
    return val;
}, zod_1.default.string().uuid("Invalid payment_method_id").nullable());
exports.createUpgradeOrderSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        payment_method_id: nullableUuidSchema.optional().default(null),
        payment_method: zod_1.default.string().trim().optional().nullable(),
        receipt: zod_1.default.string().trim().optional().nullable(),
    })
        .superRefine((data, ctx) => {
        if (!data.payment_method_id) {
            const pm = typeof data.payment_method === "string" ? data.payment_method.trim() : "";
            if (!pm) {
                ctx.addIssue({
                    code: zod_1.default.ZodIssueCode.custom,
                    path: ["payment_method"],
                    message: "payment_method is required when payment_method_id is null",
                });
            }
        }
    }),
});
