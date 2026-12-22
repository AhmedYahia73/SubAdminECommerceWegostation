import z from "zod";

const paginationFields = {
  page: z.string().regex(/^\d+$/).optional(),
  limit: z.string().regex(/^\d+$/).optional(),
  lang: z.string().min(1).optional(),
  search: z.string().optional(),
};

export const userPaginationQuerySchema = z.object({
  query: z.object(paginationFields),
});

export const userLangQuerySchema = z.object({
  query: z.object({
    lang: z.string().min(1).optional(),
  }),
});

export const userProductsQuerySchema = z.object({
  query: z.object({
    ...paginationFields,
    category_id: z.string().uuid("Invalid category ID").optional(),
  }),
});

export const userProductIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
  }),
  query: z.object({
    lang: z.string().min(1).optional(),
  }),
});

export const userProductsByBrandSchema = z.object({
  params: z.object({
    brand_id: z.string({ required_error: "Brand ID is required" }).uuid("Invalid brand ID"),
  }),
  query: z.object(paginationFields),
});

export const userProductsByDiscountSchema = z.object({
  params: z.object({
    discount_id: z.string({ required_error: "Discount ID is required" }).uuid("Invalid discount ID"),
  }),
  query: z.object(paginationFields),
});

export const userProductVariantSchema = z.object({
  body: z.object({
    product_id: z.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
    value_ids: z
      .array(z.string().uuid("Invalid value ID"), {
        required_error: "value_ids array is required",
      })
      .min(1, "At least one value ID is required"),
  }),
  query: z.object({
    lang: z.string().min(1).optional(),
  }),
});

export const userProductUpsalingSchema = z.object({
  params: z.object({
    product_id: z.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
  }),
  query: z.object({
    lang: z.string().min(1).optional(),
  }),
});

export const userProductReviewSchema = z.object({
  body: z.object({
    product_id: z.string({ required_error: "product_id is required" }).uuid("Invalid product_id"),
    rate: z.coerce
      .number({ required_error: "rate is required", invalid_type_error: "rate must be a number" })
      .min(1, "rate must be between 1 and 5")
      .max(5, "rate must be between 1 and 5"),
  }),
});

export const userProductSizeChartSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Product ID is required" }).uuid("Invalid product ID"),
  }),
  query: z.object({
    lang: z.string().min(1).optional(),
    only_available: z.enum(["true", "false"]).optional(),
  }),
});
