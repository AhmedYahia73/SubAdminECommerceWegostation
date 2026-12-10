import z from "zod";

const dateStringSchema = z
  .string()
  .trim()
  .min(1)
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date/datetime format",
  });

const requiredLangSchema = z
  .string({ required_error: "lang is required" })
  .trim()
  .min(1, "lang is required");

const sortOrderSchema = z.enum(["asc", "desc"]).optional();

export const getSalesProductReportQuerySchema = z.object({
  query: z.object({
    lang: requiredLangSchema,
    category_id: z.string().uuid("Invalid category_id").optional(),
    from: dateStringSchema.optional(),
    to: dateStringSchema.optional(),
    order_quantity: sortOrderSchema,
    order_price: sortOrderSchema,
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
  }),
});

export const getReportCategoriesSelectionQuerySchema = z.object({
  query: z.object({
    lang: requiredLangSchema,
  }),
});

export const getSalesProductVariantsReportQuerySchema = z.object({
  query: z.object({
    lang: requiredLangSchema,
    product_id: z
      .string({ required_error: "product_id is required" })
      .trim()
      .uuid("Invalid product_id"),
    from: dateStringSchema.optional(),
    to: dateStringSchema.optional(),
  }),
});

export const getPaymentMethodSalesReportQuerySchema = z.object({
  query: z.object({
    lang: requiredLangSchema,
    from: dateStringSchema.optional(),
    to: dateStringSchema.optional(),
  }),
});

export const getSalesReportQuerySchema = z.object({
  query: z.object({
    lang: z.string().trim().min(1).optional(),
    from: dateStringSchema.optional(),
    to: dateStringSchema.optional(),
  }),
});

export const getProductStockReportQuerySchema = z.object({
  query: z.object({
    lang: requiredLangSchema,
    category_id: z.string().uuid("Invalid category_id").optional(),
    product_id: z.string().uuid("Invalid product_id").optional(),
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
  }),
});

export const getProductStockListsQuerySchema = z.object({
  query: z.object({
    lang: requiredLangSchema,
    category_id: z.string().uuid("Invalid category_id").optional(),
  }),
});
