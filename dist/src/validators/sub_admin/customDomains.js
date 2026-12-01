"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.customDomainIdParamSchema = exports.assignCustomDomainSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.assignCustomDomainSchema = zod_1.default.object({
    body: zod_1.default.object({
        custom_domain: zod_1.default
            .string({ required_error: "custom_domain is required" })
            .trim()
            .min(1, "custom_domain is required"),
    }),
});
exports.customDomainIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Tenant ID is required" }).uuid("Invalid tenant ID"),
    }),
});
