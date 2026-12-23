import z from "zod";

export const posAddCartSchema = z.object({
  body: z.object({
    product_id: z.string().uuid().nullable().optional(),
    bundle_id: z.string().uuid().nullable().optional(),
    value_ids: z.array(z.string().uuid()).optional().default([]),
    quantity: z.coerce.number().positive("quantity must be greater than 0"),
    unique_key: z.string({ required_error: "unique_key is required" }).trim().min(1),
  }),
});

export const posUpdateCartSchema = z.object({
  params: z.object({
    orderProductId: z.string().uuid(),
  }),
  body: z.object({
    unique_key: z.string({ required_error: "unique_key is required" }).trim().min(1),
    quantity: z.coerce.number().positive("quantity must be greater than 0"),
  }),
});

export const posSetCartCustomerSchema = z.object({
  body: z.object({
    unique_key: z.string({ required_error: "unique_key is required" }).trim().min(1),
    customer_id: z.string().uuid().nullable(),
  }),
});
