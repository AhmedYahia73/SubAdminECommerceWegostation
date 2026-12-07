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

const nullableDateSchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return null;
    if (typeof val === "string") {
      let trimmed = val.trim();
      if (
        (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'"))
      ) {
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
  },
  z.null().or(
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  )
).optional();

const nullableLinkSchema = z.preprocess((val) => {
  if (val === undefined || val === null) return undefined;
  if (val === "") return null;
  return val;
}, z.string().max(500, "Link cannot exceed 500 characters").nullable().optional());

const nullableIdSchema = z.preprocess((val) => {
  if (val === undefined || val === null) return undefined;
  if (val === "") return null;
  return val;
}, z.string().min(1, "ID cannot be empty").nullable().optional());

export const popupTypeEnum = z.enum(["link", "product", "category", "discount", "without"]);

export const createPopupSchema = z.object({
  body: z
    .object({
      name: multilingualNameSchema,
      image: z
        .array(z.string().min(1, "Image string cannot be empty"), {
          required_error: "At least one image is required",
        })
        .min(1, "At least one image is required"),
      type: popupTypeEnum.optional().default("link"),
      link: nullableLinkSchema,
      product_id: nullableIdSchema,
      category_id: nullableIdSchema,
      discount_id: nullableIdSchema,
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
    )
    .superRefine((data, ctx) => {
      if (data.type === "product" && !data.product_id?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["product_id"],
          message: "product_id is required when type is product",
        });
      }
      if (data.type === "category" && !data.category_id?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["category_id"],
          message: "category_id is required when type is category",
        });
      }
      if (data.type === "discount" && !data.discount_id?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["discount_id"],
          message: "discount_id is required when type is discount",
        });
      }
      if (data.type === "link" && !data.link?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["link"],
          message: "link is required when type is link",
        });
      }
    }),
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
      type: popupTypeEnum.optional(),
      link: nullableLinkSchema,
      product_id: nullableIdSchema,
      category_id: nullableIdSchema,
      discount_id: nullableIdSchema,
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
