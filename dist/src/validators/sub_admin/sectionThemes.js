"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateSectionThemeDataSchema = exports.sectionThemeIdParamSchema = exports.getSectionThemesBySectionSchema = exports.activateSectionThemeSchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.activateSectionThemeSchema = zod_1.default.object({
    body: zod_1.default.object({
        section_theme_id: zod_1.default
            .string({ required_error: "section_theme_id is required" })
            .trim()
            .uuid("Invalid section_theme_id"),
    }),
});
exports.getSectionThemesBySectionSchema = zod_1.default.object({
    query: zod_1.default.object({
        section_id: zod_1.default
            .string({ required_error: "section_id is required" })
            .trim()
            .uuid("Invalid section_id"),
    }),
});
exports.sectionThemeIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string().trim().uuid("Invalid section theme id"),
    }),
});
exports.updateSectionThemeDataSchema = zod_1.default.object({
    body: zod_1.default.object({
        section_name: zod_1.default
            .string({ required_error: "section_name is required" })
            .trim()
            .min(1, "section_name is required"),
        section_theme_name: zod_1.default
            .string({ required_error: "section_theme_name is required" })
            .trim()
            .min(1, "section_theme_name is required"),
        data: zod_1.default.array(zod_1.default.any(), { required_error: "data must be a JSON array" }),
    }),
});
