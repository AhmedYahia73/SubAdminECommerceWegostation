"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.userUpdateAddressSchema = exports.userCreateAddressSchema = exports.userAddressIdParamSchema = exports.userAddressesQuerySchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.userAddressesQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        page: zod_1.default.string().regex(/^\d+$/).optional(),
        limit: zod_1.default.string().regex(/^\d+$/).optional(),
        lang: zod_1.default.string().min(1).optional(),
    }),
});
exports.userAddressIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Address ID is required" }).uuid("Invalid address ID"),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().min(1).optional(),
    }),
});
exports.userCreateAddressSchema = zod_1.default.object({
    body: zod_1.default.object({
        city_id: zod_1.default.string({ required_error: "City ID is required" }).uuid("Invalid city ID"),
        zone_id: zod_1.default.string({ required_error: "Zone ID is required" }).uuid("Invalid zone ID"),
        building_num: zod_1.default.string().optional().nullable(),
        floor: zod_1.default.string().optional().nullable(),
        address: zod_1.default.string({ required_error: "Address is required" }).trim().min(1, "Address is required"),
        street: zod_1.default.string().optional().nullable(),
        additional_data: zod_1.default.string().optional().nullable(),
        lat: zod_1.default.union([zod_1.default.number(), zod_1.default.string()]).optional().nullable(),
        lng: zod_1.default.union([zod_1.default.number(), zod_1.default.string()]).optional().nullable(),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().min(1).optional(),
    }),
});
exports.userUpdateAddressSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Address ID is required" }).uuid("Invalid address ID"),
    }),
    body: zod_1.default.object({
        city_id: zod_1.default.string().uuid("Invalid city ID").optional(),
        zone_id: zod_1.default.string().uuid("Invalid zone ID").optional(),
        building_num: zod_1.default.string().optional().nullable(),
        floor: zod_1.default.string().optional().nullable(),
        address: zod_1.default.string().trim().min(1, "Address cannot be empty").optional(),
        street: zod_1.default.string().optional().nullable(),
        additional_data: zod_1.default.string().optional().nullable(),
        lat: zod_1.default.union([zod_1.default.number(), zod_1.default.string()]).optional().nullable(),
        lng: zod_1.default.union([zod_1.default.number(), zod_1.default.string()]).optional().nullable(),
    }),
    query: zod_1.default.object({
        lang: zod_1.default.string().min(1).optional(),
    }),
});
