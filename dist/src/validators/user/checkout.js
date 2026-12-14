"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkoutSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const numericSchema = zod_1.default.preprocess((val) => {
    if (val === undefined || val === null || val === "")
        return val;
    if (typeof val === "string")
        return Number(val);
    return val;
}, zod_1.default.number({ invalid_type_error: "Must be a valid number" }));
const optionalNumericSchema = zod_1.default.preprocess((val) => {
    if (val === undefined || val === null || val === "")
        return undefined;
    if (typeof val === "string")
        return Number(val);
    return val;
}, zod_1.default.number({ invalid_type_error: "Must be a valid number" }).optional().nullable());
const guestAddressSchema = zod_1.default.object({
    city_id: zod_1.default.string({ required_error: "city_id is required" }).uuid("Invalid city_id"),
    zone_id: zod_1.default.string({ required_error: "zone_id is required" }).uuid("Invalid zone_id"),
    building_num: zod_1.default
        .string({ required_error: "building_num is required" })
        .trim()
        .min(1, "building_num is required"),
    floor: zod_1.default.string({ required_error: "floor is required" }).trim().min(1, "floor is required"),
    address: zod_1.default.string({ required_error: "address is required" }).trim().min(1, "address is required"),
    street: zod_1.default.string({ required_error: "street is required" }).trim().min(1, "street is required"),
    lat: optionalNumericSchema.refine((v) => v === undefined || v === null || (!Number.isNaN(v) && v >= -90 && v <= 90), {
        message: "lat must be a valid latitude between -90 and 90",
    }),
    lng: optionalNumericSchema.refine((v) => v === undefined || v === null || (!Number.isNaN(v) && v >= -180 && v <= 180), {
        message: "lng must be a valid longitude between -180 and 180",
    }),
    additional_data: zod_1.default.string().optional().nullable(),
});
exports.checkoutSchema = zod_1.default.object({
    body: zod_1.default.object({
        payment_method: zod_1.default
            .string({ required_error: "payment_method is required" })
            .trim()
            .min(1, "payment_method is required"),
        payment_method_id: zod_1.default.string().uuid("Invalid payment_method_id").optional().nullable(),
        receipt: zod_1.default.string().optional().nullable(),
        shiping: zod_1.default.union([zod_1.default.boolean(), zod_1.default.string(), zod_1.default.number()]).optional().nullable(),
        shiping_price: numericSchema
            .refine((v) => v === undefined || v === null || (typeof v === "number" && !Number.isNaN(v) && v >= 0), {
            message: "shiping_price must be a non-negative number",
        })
            .optional()
            .nullable(),
        address_id: zod_1.default.string().uuid("Invalid address_id").optional().nullable(),
        address: guestAddressSchema.optional().nullable(),
        customer_name: zod_1.default.string().trim().optional().nullable(),
        customer_phone: zod_1.default.string().trim().optional().nullable(),
        customer_whats_app: zod_1.default.string().trim().optional().nullable(),
        wallet_phone: zod_1.default.string().trim().optional().nullable(),
        unique_key: zod_1.default.string().trim().min(1).optional().nullable(),
    }),
    query: zod_1.default.object({
        unique_key: zod_1.default.string().trim().min(1).optional(),
        lang: zod_1.default.string().trim().min(1).optional(),
    }),
});
