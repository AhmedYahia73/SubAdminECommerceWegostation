"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUpdatePaymobSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const multilingualNameSchema = zod_1.default.union([
    zod_1.default.string().min(1, "Name is required").transform((val) => ({ en: val, ar: val })),
    zod_1.default.record(zod_1.default.string(), zod_1.default.string()).refine((obj) => Object.keys(obj).length > 0 && Object.values(obj).some((v) => v.trim().length > 0), { message: "At least one language is required for name" }),
]);
const optionalIdField = zod_1.default.preprocess((val) => {
    if (val === undefined || val === null)
        return val;
    const str = String(val).trim();
    return str === "" ? null : str;
}, zod_1.default.string().optional().nullable());
exports.createUpdatePaymobSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: multilingualNameSchema,
        logo: zod_1.default.preprocess((val) => {
            if (val === undefined || val === null || val === "")
                return undefined;
            if (typeof val === "string")
                return val.trim() || undefined;
            return val;
        }, zod_1.default.string().min(1).optional()),
        api_key: zod_1.default.string({ required_error: "API key is required" }).min(1, "API key is required"),
        iframe_id: optionalIdField,
        iframid: optionalIdField,
        integration_id: optionalIdField,
        wallet_integration_id: optionalIdField,
        wallet_name: multilingualNameSchema.optional().nullable(),
        wallet_logo: zod_1.default.preprocess((val) => {
            if (val === undefined || val === null || val === "")
                return null;
            if (typeof val === "string")
                return val.trim() || null;
            return val;
        }, zod_1.default.string().min(1).nullable().optional()),
        wallet_status: zod_1.default
            .preprocess((val) => {
            if (val === undefined || val === null)
                return val;
            return typeof val === "string" ? val === "true" || val === "1" : Boolean(val);
        }, zod_1.default.boolean())
            .optional(),
        hmac: zod_1.default.string({ required_error: "HMAC is required" }).min(1, "HMAC is required"),
        type: zod_1.default.enum(["test", "live"], { required_error: "Type must be test or live" }).default("test"),
        status: zod_1.default
            .preprocess((val) => (typeof val === "string" ? val === "true" || val === "1" : val), zod_1.default.boolean())
            .default(true),
    })
        .superRefine((data, ctx) => {
        const iframeId = data.iframe_id ?? data.iframid ?? null;
        const integrationId = data.integration_id ?? null;
        const walletIntegrationId = data.wallet_integration_id ?? null;
        if (iframeId && !integrationId) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                message: "integration_id is required when iframe_id is provided",
                path: ["integration_id"],
            });
        }
        if (integrationId && !iframeId) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                message: "iframe_id is required when integration_id is provided",
                path: ["iframe_id"],
            });
        }
        if (!walletIntegrationId && (!iframeId || !integrationId)) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                message: "Either card credentials (iframe_id & integration_id) or wallet_integration_id is required",
                path: ["wallet_integration_id"],
            });
        }
    }),
});
