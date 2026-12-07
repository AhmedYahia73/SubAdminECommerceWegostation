import z from "zod";
import { booleanSchema, optionalIntSchema } from "./common";

export const createSubCategorySchema = z.object({
  body: z.object({
    name: z.record(z.string()).refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
      message: "At least the primary language name is required",
    }),
    category_id: z.string({ required_error: "category_id is required" }).uuid("Invalid category_id"),
    order_number: optionalIntSchema,
    featured: booleanSchema,
    banner: z.string().optional().nullable(),
    cover_image: z.string().optional().nullable(),
  }),
});

export const updateSubCategorySchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Sub-category ID is required" }).uuid("Invalid sub-category ID"),
  }),
  body: z.object({
    name: z.record(z.string()).optional(),
    category_id: z.string().uuid("Invalid category_id").optional(),
    order_number: optionalIntSchema,
    featured: booleanSchema,
    banner: z.string().optional().nullable(),
    cover_image: z.string().optional().nullable(),
  }),
});

export const subCategoryIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Sub-category ID is required" }).uuid("Invalid sub-category ID"),
  }),
});
