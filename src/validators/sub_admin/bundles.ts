import z from "zod";

const booleanSchema = z.preprocess((val) => {
  if (typeof val === "string") {
    if (val === "true" || val === "1") return true;
    if (val === "false" || val === "0") return false;
  }
  return val;
}, z.boolean());

const priceSchema = z.union([
  z.number().min(0, "Price must be non-negative"),
  z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid price format"),
]);

export const bundleItemSchema = z.object({
  product_id: z.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
  values_ids: z
    .array(z.string().uuid("Invalid value ID"))
    .optional()
    .nullable()
    .transform((val) => val ?? []),
});

export const createBundleSchema = z.object({
  body: z.object({
    name: z.record(z.string()).refine(
      (obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0,
      { message: "At least the primary language name is required" }
    ),
    description: z.record(z.string()).optional().nullable(),
    image: z.string({ required_error: "Main bundle image is required" }).min(1, "Main bundle image is required"),
    gallery: z.array(z.string()).optional().nullable(),
    price: priceSchema.default(0),
    status: booleanSchema.optional().default(true),
    tax_id: z.string().uuid("Invalid tax ID").optional().nullable(),
    bundle_items: z.array(bundleItemSchema).optional(),
  }),
});

export const updateBundleSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Bundle ID is required" }).uuid("Invalid bundle ID"),
  }),
  body: z.object({
    name: z
      .record(z.string())
      .refine(
        (obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0,
        { message: "At least the primary language name is required" }
      )
      .optional(),
    description: z.record(z.string()).optional().nullable(),
    image: z.string().min(1, "Main bundle image cannot be empty").optional(),
    gallery: z.array(z.string()).optional().nullable(),
    price: priceSchema.optional(),
    status: booleanSchema.optional(),
    tax_id: z.string().uuid("Invalid tax ID").optional().nullable(),
    bundle_items: z.array(bundleItemSchema).optional(),
  }),
});

export const bundleIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Bundle ID is required" }).uuid("Invalid bundle ID"),
  }),
});
