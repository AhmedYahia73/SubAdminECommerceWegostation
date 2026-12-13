import z from "zod";
import { booleanSchema, optionalIntSchema } from "./common";

export const createCategorySchema = z.object({
  body: z.object({
    name: z.record(z.string()).refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
      message: "At least the primary language name is required",
    }),
    category_id: z.string().uuid().optional().nullable(),
    order_number: optionalIntSchema,
    featured: booleanSchema,
    banner: z.string().optional().nullable(),
    cover_image: z.string().optional().nullable(),
    size_chart_id: z.string().uuid("Invalid size chart ID").optional().nullable(),
  }).refine(
    (data) => {
      // If category_id is provided, it must be a valid UUID (non-empty after trim)
      if (data.category_id !== null && data.category_id !== undefined) {
        return data.category_id.trim() !== "";
      }
      return true;
    },
    {
      message: "category_id must be a valid UUID if provided",
      path: ["category_id"],
    }
  ),
});

export const updateCategorySchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Category ID is required" }).uuid("Invalid category ID"),
  }),
  body: z.object({
    name: z.record(z.string()).optional(),
    category_id: z.string().uuid().optional().nullable(),
    order_number: optionalIntSchema,
    featured: booleanSchema,
    banner: z.string().optional().nullable(),
    cover_image: z.string().optional().nullable(),
    size_chart_id: z.string().uuid("Invalid size chart ID").optional().nullable(),
  }),
});

export const categoryIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Category ID is required" }).uuid("Invalid category ID"),
  }),
});
