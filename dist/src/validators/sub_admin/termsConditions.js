"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.upsertTermsConditionsSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.upsertTermsConditionsSchema = zod_1.default.object({
    body: zod_1.default.object({
        terms: zod_1.default.string().trim().optional().nullable(),
        conditions: zod_1.default.string().trim().optional().nullable(),
    }),
});
