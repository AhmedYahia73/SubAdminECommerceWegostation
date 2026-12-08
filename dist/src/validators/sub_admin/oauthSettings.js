"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.upsertAppleAuthSettingsSchema = exports.upsertGoogleAuthSettingsSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.upsertGoogleAuthSettingsSchema = zod_1.default.object({
    body: zod_1.default.object({
        client_id: zod_1.default
            .string({ required_error: "client_id is required" })
            .trim()
            .min(1, "client_id is required"),
        client_secret: zod_1.default
            .string({ required_error: "client_secret is required" })
            .trim()
            .min(1, "client_secret is required"),
        status: zod_1.default.boolean().optional(),
    }),
});
exports.upsertAppleAuthSettingsSchema = zod_1.default.object({
    body: zod_1.default.object({
        client_id: zod_1.default
            .string({ required_error: "client_id is required" })
            .trim()
            .min(1, "client_id is required"),
        team_id: zod_1.default
            .string({ required_error: "team_id is required" })
            .trim()
            .min(1, "team_id is required"),
        key_id: zod_1.default
            .string({ required_error: "key_id is required" })
            .trim()
            .min(1, "key_id is required"),
        private_key: zod_1.default
            .string({ required_error: "private_key is required" })
            .trim()
            .min(1, "private_key is required"),
        status: zod_1.default.boolean().optional(),
    }),
});
