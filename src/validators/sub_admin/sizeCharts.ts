import z from "zod";

const fitTypeEnum = z.enum(["slim", "regular", "relaxed", "oversized"]);
const stretchTypeEnum = z.enum(["no_stretch", "slight_stretch", "medium_stretch", "high_stretch"]);

const combinationItemSchema = z.object({
  size_value_id: z.string().uuid("Invalid size_value_id"),
  measurement_point_id: z.string().uuid("Invalid measurement_point_id"),
  cm_value: z.string().max(50).optional().nullable(),
  inch_value: z.string().max(50).optional().nullable(),
});

export const createSizeChartSchema = z.object({
  body: z.object({
    name: z
      .record(z.string())
      .refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
        message: "At least the primary language name is required",
      }),
    description: z.record(z.string()).optional().nullable(),
    images: z.array(z.string()).optional().nullable(),
    fit_type: fitTypeEnum.optional().nullable(),
    stretch_type: stretchTypeEnum.optional().nullable(),
    has_inches: z.boolean().optional(),
    has_cm: z.boolean().optional(),
    combinations: z.array(combinationItemSchema).optional(),
  }),
});

export const updateSizeChartSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Size chart ID is required" }).uuid("Invalid size chart ID"),
  }),
  body: z.object({
    name: z
      .record(z.string())
      .refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
        message: "At least the primary language name is required",
      })
      .optional(),
    description: z.record(z.string()).optional().nullable(),
    images: z.array(z.string()).optional().nullable(),
    fit_type: fitTypeEnum.optional().nullable(),
    stretch_type: stretchTypeEnum.optional().nullable(),
    has_inches: z.boolean().optional(),
    has_cm: z.boolean().optional(),
    combinations: z.array(combinationItemSchema).optional(),
  }),
});

export const sizeChartIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Size chart ID is required" }).uuid("Invalid size chart ID"),
  }),
});
