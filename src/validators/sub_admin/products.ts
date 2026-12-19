import z from "zod";
import { optionalIntSchema } from "./common";

const nonNegativeIntSchema = z.preprocess(
  (val) => (typeof val === "string" && val.trim() !== "" ? Number(val) : val),
  z.number().int().min(0)
);

const booleanSchema = z.preprocess((val) => {
  if (typeof val === "string") {
    if (val === "true" || val === "1") return true;
    if (val === "false" || val === "0") return false;
  }
  return val;
}, z.boolean());

const nullableIntSchema = z.preprocess((val) => {
  if (val === "" || val === undefined) return val === "" ? null : undefined;
  if (typeof val === "string") return Number(val);
  return val;
}, z.number().int().nullable().optional());

const stockStatusEnum = z.enum(["show", "hide", "specific"]);

function validateSpecificStock(
  data: { stock_status?: "show" | "hide" | "specific"; specific_stock?: number | null },
  ctx: z.RefinementCtx
) {
  if (data.stock_status === "specific") {
    if (data.specific_stock === undefined || data.specific_stock === null || data.specific_stock <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["specific_stock"],
        message: "specific_stock is required and must be greater than 0 when stock_status is specific",
      });
    }
  }
}

export const priceTierItemSchema = z.object({
  id: z.string().uuid().optional(),
  quantity: nonNegativeIntSchema.refine((q) => q >= 1, {
    message: "Tier quantity must be at least 1",
  }),
  price: z.union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)]),
});

function hasDuplicateTierQuantities(tiers?: Array<{ quantity: number }>): boolean {
  if (!tiers || tiers.length === 0) return false;
  const seen = new Set<number>();
  for (const t of tiers) {
    if (seen.has(t.quantity)) return true;
    seen.add(t.quantity);
  }
  return false;
}

const priceTiersArraySchema = z
  .array(priceTierItemSchema)
  .optional()
  .refine((tiers) => !hasDuplicateTierQuantities(tiers), {
    message: "Duplicate quantity found in price_tiers",
  });

const valueIdItemSchema = z.union([
  z.string().min(1, "Value ID cannot be empty"),
  z.object({ id: z.string().min(1, "Value ID cannot be empty") }).passthrough(),
]);

export const variantItemSchema = z.object({
  id: z.string().uuid().optional(),
  value_ids: z.array(valueIdItemSchema).min(1, "At least one value ID is required"),
  sku: z.string().optional().nullable(),
  scan_code: z.string().optional().nullable(),
  quantity: z
    .preprocess(
      (val) => (typeof val === "string" && val.trim() !== "" ? Number(val) : val),
      z.number().int()
    )
    .default(1),
  price: z.union([z.number(), z.string().regex(/^\d+(\.\d{1,2})?$/)]).default(0),
  image: z.string().optional().nullable(),
  price_tiers: priceTiersArraySchema,
});

export const createProductSchema = z.object({
  body: z.object({
    name: z.record(z.string()).refine(
      (obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0,
      { message: "At least the primary language name is required" }
    ),
    description: z.record(z.string()).optional().nullable(),
    category_id: z.string({ required_error: "Category ID is required" }).uuid("Invalid category ID"),
    sub_category_id: z.string().uuid("Invalid sub category ID").optional().nullable(),
    brand_id: z.string().uuid("Invalid brand ID").optional().nullable(),
    discount_id: z.string().uuid("Invalid discount ID").optional().nullable(),
    flash_discount_id: z.string().uuid("Invalid flash discount ID").optional().nullable(),
    tax_id: z.string().uuid("Invalid tax ID").optional().nullable(),
    custom_label_id: z.string().uuid("Invalid custom label ID").optional().nullable(),
    warrantly_id: z.string().uuid("Invalid warranty ID").optional().nullable(),
    warrantly_note: z.string().optional().nullable(),
    size_chart_id: z.string().uuid("Invalid size chart ID").optional().nullable(),
    today_deal: booleanSchema.optional(),
    free_shipping: booleanSchema.optional(),
    shipping_days: optionalIntSchema,
    stock: nonNegativeIntSchema.default(0),
    price: z.union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)]).default(0),
    published: booleanSchema.optional(),
    is_featured: booleanSchema.optional(),
    recomm_products_ids: z.array(z.string().uuid("Invalid recommended product ID")).optional().nullable(),
    related_stock: booleanSchema.optional(),
    stock_status: stockStatusEnum.optional(),
    specific_stock: nullableIntSchema,
    code: z.string().trim().max(100).optional().nullable(),
    scanCode: z.string().trim().max(100).optional().nullable(),
    unitId: z.string().uuid("Invalid unit ID").optional().nullable(),
    hasSerial: booleanSchema.optional(),
    alertStock: z
      .preprocess(
        (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v),
        z.number().min(0)
      )
      .optional(),
    alertExpiryDateByDays: nullableIntSchema,
    visibility: z.enum(["all", "pos", "online"]).optional(),
    image: z.string({ required_error: "Main product image is required" }).min(1, "Main product image is required"),
    gallery: z.array(z.string()).optional().nullable(),
    price_tiers: priceTiersArraySchema,
    product_values: z.array(variantItemSchema).optional(),
  }).superRefine(validateSpecificStock),
});

export const updateProductSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
  }),
  body: z.object({
    name: z.record(z.string()).optional(),
    description: z.record(z.string()).optional().nullable(),
    category_id: z.string().uuid("Invalid category ID").optional(),
    sub_category_id: z.string().uuid("Invalid sub category ID").optional().nullable(),
    brand_id: z.string().uuid("Invalid brand ID").optional().nullable(),
    discount_id: z.string().uuid("Invalid discount ID").optional().nullable(),
    flash_discount_id: z.string().uuid("Invalid flash discount ID").optional().nullable(),
    tax_id: z.string().uuid("Invalid tax ID").optional().nullable(),
    custom_label_id: z.string().uuid("Invalid custom label ID").optional().nullable(),
    warrantly_id: z.string().uuid("Invalid warranty ID").optional().nullable(),
    warrantly_note: z.string().optional().nullable(),
    size_chart_id: z.string().uuid("Invalid size chart ID").optional().nullable(),
    today_deal: booleanSchema.optional(),
    free_shipping: booleanSchema.optional(),
    shipping_days: optionalIntSchema,
    stock: nonNegativeIntSchema.optional(),
    price: z.union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,2})?$/)]).optional(),
    published: booleanSchema.optional(),
    is_featured: booleanSchema.optional(),
    recomm_products_ids: z.array(z.string().uuid("Invalid recommended product ID")).optional().nullable(),
    related_stock: booleanSchema.optional(),
    stock_status: stockStatusEnum.optional(),
    specific_stock: nullableIntSchema,
    code: z.string().trim().max(100).optional().nullable(),
    scanCode: z.string().trim().max(100).optional().nullable(),
    unitId: z.string().uuid("Invalid unit ID").optional().nullable(),
    hasSerial: booleanSchema.optional(),
    alertStock: z
      .preprocess(
        (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v),
        z.number().min(0)
      )
      .optional(),
    alertExpiryDateByDays: nullableIntSchema,
    visibility: z.enum(["all", "pos", "online"]).optional(),
    image: z.string().optional(),
    gallery: z.array(z.string()).optional().nullable(),
    price_tiers: priceTiersArraySchema,
    product_values: z.array(variantItemSchema).optional(),
  }).superRefine(validateSpecificStock),
});

export const productIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
  }),
});

export const productCategoryIdParamSchema = z.object({
  params: z.object({
    category_id: z.string({ required_error: "Category ID is required" }).uuid("Invalid category ID"),
  }),
});

export const importProductsSchema = z.object({
  query: z.object({
    mode: z.enum(["validate", "commit"]).optional(),
  }),
});
