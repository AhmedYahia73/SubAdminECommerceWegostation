"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.upsertThemeSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.upsertThemeSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string({ required_error: "Theme name is required" }).trim().min(1, "Theme name is required"),
    }),
});
