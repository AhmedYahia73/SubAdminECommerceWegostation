import z from "zod";

export const getCartSchema = z.object({
  query: z.object({
    unique_key: z.string().min(1, "unique_key cannot be empty").optional(),
    lang: z.string().min(1).optional(),
  }),
});

export const addToCartSchema = z.object({
  body: z
    .object({
      product_id: z.string().uuid("Invalid product ID").optional(),
      bundle_id: z.string().uuid("Invalid bundle ID").optional(),
      value_ids: z.array(z.string().uuid("Invalid value ID")).optional().default([]),
      quantity: z.number().int().min(1, "Quantity must be at least 1").optional().default(1),
      unique_key: z.string().min(1, "unique_key cannot be empty").optional(),
    })
    .refine((data) => Boolean(data.product_id) !== Boolean(data.bundle_id), {
      message: "Provide either product_id or bundle_id",
    }),
  query: z.object({
    lang: z.string().min(1).optional(),
  }),
});

export const updateCartItemSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Cart item ID is required" }).uuid("Invalid cart item ID"),
  }),
  body: z
    .object({
      quantity: z.number().int().min(1, "Quantity must be at least 1").optional(),
      value_ids: z.array(z.string().uuid("Invalid value ID")).optional(),
      unique_key: z.string().min(1, "unique_key cannot be empty").optional(),
    })
    .refine((data) => data.quantity !== undefined || data.value_ids !== undefined, {
      message: "At least quantity or value_ids must be provided",
    }),
  query: z.object({
    unique_key: z.string().min(1, "unique_key cannot be empty").optional(),
    lang: z.string().min(1).optional(),
  }),
});

export const cartItemIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Cart item ID is required" }).uuid("Invalid cart item ID"),
  }),
  query: z.object({
    unique_key: z.string().min(1, "unique_key cannot be empty").optional(),
    lang: z.string().min(1).optional(),
  }),
});
