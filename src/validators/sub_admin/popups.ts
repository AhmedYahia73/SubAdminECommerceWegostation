import z from "zod";
import { booleanSchema } from "./common";

const multilingualNameSchema = z
  .record(z.string(), z.string({ required_error: "Language translation must be a string" }))
  .refine(
    (obj) => Object.keys(obj).length > 0 && Object.values(obj).some((v) => v.trim().length > 0),
    { message: "At least one language is required for name" }
  );

const optionalMultilingualSchema = z
  .record(z.string(), z.string())
  .optional()
  .nullable();

const nullableDateSchema = z.preprocess((val) => {
  if (val === "" || val === undefined) return val === "" ? null : undefined;
  return val;
}, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format").nullable().optional());

export const createPopupSchema = z.object({
  body: z
    .object({
      name: multilingualNameSchema,
      image: z
        .array(z.string().min(1, "Image string cannot be empty"), {
          required_error: "At least one image is required",
        })
        .min(1, "At least one image is required"),
      link: z.string().max(500, "Link cannot exceed 500 characters").optional().nullable(),
      description: optionalMultilingualSchema,
      start_date: nullableDateSchema,
      end_date: nullableDateSchema,
      status: booleanSchema.optional().default(true),
    })
    .refine(
      (data) => !data.start_date || !data.end_date || data.end_date >= data.start_date,
      {
        message: "end_date must be greater than or equal to start_date",
        path: ["end_date"],
      }
    ),
});

export const updatePopupSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Popup ID is required" }).min(1, "Popup ID is required"),
  }),
  body: z
    .object({
      name: multilingualNameSchema.optional(),
      image: z
        .array(z.string().min(1, "Image string cannot be empty"))
        .min(1, "Image array cannot be empty")
        .optional(),
      link: z.string().max(500, "Link cannot exceed 500 characters").optional().nullable(),
      description: optionalMultilingualSchema,
      start_date: nullableDateSchema,
      end_date: nullableDateSchema,
      status: booleanSchema.optional(),
    })
    .refine(
      (data) => !data.start_date || !data.end_date || data.end_date >= data.start_date,
      {
        message: "end_date must be greater than or equal to start_date",
        path: ["end_date"],
      }
    ),
});

export const popupIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Popup ID is required" }).min(1, "Popup ID is required"),
  }),
});
