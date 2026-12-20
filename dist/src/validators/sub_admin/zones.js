"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.zoneIdParamSchema = exports.updateZoneSchema = exports.createZoneSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const priceSchema = zod_1.default.preprocess((val) => {
    if (typeof val === "string" && val.trim() !== "")
        return Number(val);
    return val;
}, zod_1.default
    .number({
    required_error: "Price is required",
    invalid_type_error: "Price must be a valid number",
})
    .refine((v) => !Number.isNaN(v) && v >= 0, {
    message: "Price must be a non-negative number",
}));
exports.createZoneSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.array(zod_1.default.string()).min(1, "At least one zone name is required"),
        city_id: zod_1.default.string({ required_error: "City ID is required" }).uuid("Invalid city ID"),
        price: priceSchema,
        status: zod_1.default.boolean().optional(),
    }),
});
exports.updateZoneSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Zone ID is required" }).uuid("Invalid zone ID"),
    }),
    body: zod_1.default.object({
        name: zod_1.default.array(zod_1.default.string()).min(1).optional(),
        city_id: zod_1.default.string().uuid().optional(),
        price: priceSchema.optional(),
        status: zod_1.default.boolean().optional(),
    }),
});
exports.zoneIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Zone ID is required" }).uuid("Invalid zone ID"),
    }),
});
