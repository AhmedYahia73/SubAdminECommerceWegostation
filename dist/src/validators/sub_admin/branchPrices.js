"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.upsertBranchPriceSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.upsertBranchPriceSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: zod_1.default
        .object({
        branchId: zod_1.default.string().trim().min(1),
        price: zod_1.default.number().min(0),
        active: zod_1.default.boolean(),
        values: zod_1.default
            .array(zod_1.default.object({
            productValueId: zod_1.default.string().trim().min(1),
            price: zod_1.default.number().min(0),
        }))
            .optional(),
    })
        .strict(),
});
