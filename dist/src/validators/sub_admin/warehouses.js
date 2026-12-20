"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateWarehouseSchema = exports.createWarehouseSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createWarehouseSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1, "name is required").max(255),
        nameAr: zod_1.default.string().trim().min(1, "nameAr is required").max(255),
        branchIds: zod_1.default.array(zod_1.default.string().trim().min(1)),
        status: zod_1.default.enum(["active", "inactive"]),
    })
        .strict(),
});
exports.updateWarehouseSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255).optional(),
        nameAr: zod_1.default.string().trim().min(1).max(255).optional(),
        branchIds: zod_1.default.array(zod_1.default.string().trim().min(1)).optional(),
        status: zod_1.default.enum(["active", "inactive"]).optional(),
    })
        .strict(),
});
