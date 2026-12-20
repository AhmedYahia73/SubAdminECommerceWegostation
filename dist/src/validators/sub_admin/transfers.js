"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTransferSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createTransferSchema = zod_1.default.object({
    body: zod_1.default.object({
        fromType: zod_1.default.enum(["warehouse", "branch"]),
        fromId: zod_1.default.string().trim().min(1),
        toType: zod_1.default.enum(["warehouse", "branch"]),
        toId: zod_1.default.string().trim().min(1),
        reason: zod_1.default.string().trim().min(1, "reason is required"),
        lines: zod_1.default
            .array(zod_1.default.object({
            productId: zod_1.default.string().trim().min(1),
            productValueId: zod_1.default.string().trim().min(1).optional().nullable(),
            quantity: zod_1.default.number().gt(0),
            serials: zod_1.default.array(zod_1.default.string()).optional(),
        }))
            .min(1),
    }),
});
