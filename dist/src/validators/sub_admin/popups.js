"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.popupIdParamSchema = exports.updatePopupSchema = exports.createPopupSchema = exports.popupTypeEnum = void 0;
const zod_1 = __importDefault(require("zod"));
const common_1 = require("./common");
const multilingualNameSchema = zod_1.default
    .record(zod_1.default.string(), zod_1.default.string({ required_error: "Language translation must be a string" }))
    .refine((obj) => Object.keys(obj).length > 0 && Object.values(obj).some((v) => v.trim().length > 0), { message: "At least one language is required for name" });
const optionalMultilingualSchema = zod_1.default
    .record(zod_1.default.string(), zod_1.default.string())
    .optional()
    .nullable();
const nullableDateSchema = zod_1.default.preprocess((val) => {
    if (val === undefined || val === null)
        return null;
    if (typeof val === "string") {
        let trimmed = val.trim();
        if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
            (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
            trimmed = trimmed.slice(1, -1).trim();
        }
        if (trimmed === "" || trimmed === "null" || trimmed === "undefined") {
            return null;
        }
        const isoDateMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s].*)?$/);
        if (isoDateMatch) {
            return isoDateMatch[1];
        }
        return trimmed;
    }
    return val;
}, zod_1.default.null().or(zod_1.default.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"))).optional();
const nullableLinkSchema = zod_1.default.preprocess((val) => {
    if (val === undefined || val === null)
        return undefined;
    if (val === "")
        return null;
    return val;
}, zod_1.default.string().max(500, "Link cannot exceed 500 characters").nullable().optional());
const nullableIdSchema = zod_1.default.preprocess((val) => {
    if (val === undefined || val === null)
        return undefined;
    if (val === "")
        return null;
    return val;
}, zod_1.default.string().min(1, "ID cannot be empty").nullable().optional());
exports.popupTypeEnum = zod_1.default.enum(["link", "product", "category", "discount", "without"]);
exports.createPopupSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: multilingualNameSchema,
        image: zod_1.default
            .array(zod_1.default.string().min(1, "Image string cannot be empty"), {
            required_error: "At least one image is required",
        })
            .min(1, "At least one image is required"),
        type: exports.popupTypeEnum.optional().default("link"),
        link: nullableLinkSchema,
        product_id: nullableIdSchema,
        category_id: nullableIdSchema,
        discount_id: nullableIdSchema,
        description: optionalMultilingualSchema,
        start_date: nullableDateSchema,
        end_date: nullableDateSchema,
        status: common_1.booleanSchema.optional().default(true),
    })
        .refine((data) => !data.start_date || !data.end_date || data.end_date >= data.start_date, {
        message: "end_date must be greater than or equal to start_date",
        path: ["end_date"],
    })
        .superRefine((data, ctx) => {
        if (data.type === "product" && !data.product_id?.trim()) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                path: ["product_id"],
                message: "product_id is required when type is product",
            });
        }
        if (data.type === "category" && !data.category_id?.trim()) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                path: ["category_id"],
                message: "category_id is required when type is category",
            });
        }
        if (data.type === "discount" && !data.discount_id?.trim()) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                path: ["discount_id"],
                message: "discount_id is required when type is discount",
            });
        }
        if (data.type === "link" && !data.link?.trim()) {
            ctx.addIssue({
                code: zod_1.default.ZodIssueCode.custom,
                path: ["link"],
                message: "link is required when type is link",
            });
        }
    }),
});
exports.updatePopupSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Popup ID is required" }).min(1, "Popup ID is required"),
    }),
    body: zod_1.default
        .object({
        name: multilingualNameSchema.optional(),
        image: zod_1.default
            .array(zod_1.default.string().min(1, "Image string cannot be empty"))
            .min(1, "Image array cannot be empty")
            .optional(),
        type: exports.popupTypeEnum.optional(),
        link: nullableLinkSchema,
        product_id: nullableIdSchema,
        category_id: nullableIdSchema,
        discount_id: nullableIdSchema,
        description: optionalMultilingualSchema,
        start_date: nullableDateSchema,
        end_date: nullableDateSchema,
        status: common_1.booleanSchema.optional(),
    })
        .refine((data) => !data.start_date || !data.end_date || data.end_date >= data.start_date, {
        message: "end_date must be greater than or equal to start_date",
        path: ["end_date"],
    }),
});
exports.popupIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Popup ID is required" }).min(1, "Popup ID is required"),
    }),
});
