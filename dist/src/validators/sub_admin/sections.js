"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sectionIdentifierParamSchema = exports.upsertSectionSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const arrayDataSchema = zod_1.default.preprocess((val) => {
    if (typeof val === "string") {
        try {
            return JSON.parse(val);
        }
        catch {
            return val;
        }
    }
    return val;
}, zod_1.default.array(zod_1.default.any()));
const objectSettingsSchema = zod_1.default.preprocess((val) => {
    if (typeof val === "string") {
        try {
            return JSON.parse(val);
        }
        catch {
            return val;
        }
    }
    return val;
}, zod_1.default.record(zod_1.default.any()));
const numberOrderSchema = zod_1.default.preprocess((val) => {
    if (val === undefined || val === null || val === "")
        return undefined;
    const num = Number(val);
    return Number.isNaN(num) ? val : num;
}, zod_1.default.number().int());
const booleanStatusSchema = zod_1.default.preprocess((val) => {
    if (typeof val === "string") {
        const lower = val.trim().toLowerCase();
        if (lower === "true" || lower === "1")
            return true;
        if (lower === "false" || lower === "0")
            return false;
    }
    return val;
}, zod_1.default.boolean());
exports.upsertSectionSchema = zod_1.default.object({
    body: zod_1.default.object({
        name: zod_1.default.string().trim().optional(),
        type: zod_1.default.string().trim().optional(),
        order: numberOrderSchema.optional(),
        settings: objectSettingsSchema.optional(),
        data: arrayDataSchema.optional(),
        status: booleanStatusSchema.optional(),
    }),
});
exports.sectionIdentifierParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        identifier: zod_1.default.string().trim().min(1, "Section identifier is required"),
    }),
});
