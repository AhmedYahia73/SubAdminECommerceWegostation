"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.userZonesQuerySchema = exports.userLangQuerySchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.userLangQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        lang: zod_1.default.string().min(1).optional(),
    }),
});
exports.userZonesQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        city_id: zod_1.default.string().uuid("Invalid city_id").optional(),
        lang: zod_1.default.string().min(1).optional(),
    }),
});
