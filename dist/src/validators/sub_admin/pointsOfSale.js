"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updatePointOfSaleSchema = exports.createPointOfSaleSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.createPointOfSaleSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255),
        nameAr: zod_1.default.string().trim().min(1).max(255),
        branchId: zod_1.default.string().trim().min(1),
        printType: zod_1.default.enum(["usb", "network"]),
        printerHost: zod_1.default.string().trim().max(255).optional().nullable(),
        printerName: zod_1.default.string().trim().min(1, "printerName is required").max(255),
        printerIp: zod_1.default.string().trim().min(1, "printerIp is required").max(255),
        status: zod_1.default.enum(["active", "inactive"]),
        financialAccountIds: zod_1.default.array(zod_1.default.string().trim().min(1)).min(1),
    })
        .strict()
        .refine((d) => (d.printType === "network" && Boolean(d.printerHost)) ||
        (d.printType === "usb" && (d.printerHost === undefined || d.printerHost === null)), { message: "printerHost is required for network printers and must be null/omitted for usb" }),
});
exports.updatePointOfSaleSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255).optional(),
        nameAr: zod_1.default.string().trim().min(1).max(255).optional(),
        branchId: zod_1.default.string().trim().min(1).optional(),
        printType: zod_1.default.enum(["usb", "network"]).optional(),
        printerHost: zod_1.default.string().trim().max(255).optional().nullable(),
        printerName: zod_1.default.string().trim().min(1).max(255).optional(),
        printerIp: zod_1.default.string().trim().min(1).max(255).optional(),
        status: zod_1.default.enum(["active", "inactive"]).optional(),
        financialAccountIds: zod_1.default.array(zod_1.default.string().trim().min(1)).min(1).optional(),
    })
        .strict(),
});
