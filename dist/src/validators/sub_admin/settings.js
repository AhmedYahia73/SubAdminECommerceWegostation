"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.upsertSettingsSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.upsertSettingsSchema = zod_1.default.object({
    body: zod_1.default.object({
        whatsapp: zod_1.default.string().trim().optional().nullable(),
        instagram: zod_1.default.string().trim().optional().nullable(),
        tiktok: zod_1.default.string().trim().optional().nullable(),
        facebook: zod_1.default.string().trim().optional().nullable(),
        brand_name: zod_1.default.record(zod_1.default.string()).optional().nullable(),
        logo: zod_1.default.string().trim().optional().nullable(),
        lat: zod_1.default.union([zod_1.default.number(), zod_1.default.string()]).optional().nullable(),
        lng: zod_1.default.union([zod_1.default.number(), zod_1.default.string()]).optional().nullable(),
        address: zod_1.default.string().trim().optional().nullable(),
        review_active: zod_1.default.boolean().optional(),
        stockPurchase: zod_1.default.boolean().optional(),
        onlineWithPos: zod_1.default.boolean().optional(),
        installmentInterestRate: zod_1.default.coerce.number().min(0).max(100).optional(),
        installmentMinDownPaymentPercent: zod_1.default.coerce.number().min(0).max(100).optional(),
        installmentMaxMonths: zod_1.default.coerce.number().int().min(1).optional(),
        currency: zod_1.default.string().trim().max(20).optional().nullable(),
        primaryColor: zod_1.default.string().trim().min(1, "primaryColor is required").max(50),
        secondaryColor: zod_1.default.string().trim().max(50).optional().nullable(),
    }),
});
