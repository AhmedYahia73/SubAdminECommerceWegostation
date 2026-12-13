import z from "zod";

const dateStringSchema = z
  .string()
  .trim()
  .min(1)
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date/datetime format",
  });

export const userOrdersQuerySchema = z.object({
  query: z.object({
    lang: z.string().trim().min(1).optional(),
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    status: z
      .enum(["pending", "approve", "reject", "canceled", "returned", "out_for_deliver", "delivered"])
      .optional(),
    date_from: dateStringSchema.optional(),
    date_to: dateStringSchema.optional(),
    search: z.string().trim().optional(),
    payment_method: z.string().trim().min(1).optional(),
    payment_method_id: z.string().uuid("Invalid payment_method_id").optional(),
  }),
});

export const userOrderByIdSchema = z.object({
  params: z.object({
    id: z
      .string({ required_error: "Order number or ID is required" })
      .trim()
      .min(1, "Order number or ID is required"),
  }),
  query: z.object({
    lang: z.string().trim().min(1).optional(),
  }),
});

export const trackOrderSchema = z.object({
  params: z.object({
    order_number: z
      .string({ required_error: "order_number is required" })
      .trim()
      .min(1, "order_number is required"),
  }),
  query: z.object({
    lang: z.string().trim().min(1).optional(),
  }),
});

export const rateCustomerOrderSchema = z.object({
  body: z.object({
    order_id: z.string({ required_error: "order_id is required" }).uuid("Invalid order_id"),
    rate: z.coerce
      .number({ required_error: "rate is required", invalid_type_error: "rate must be a number" })
      .min(1, "rate must be between 1 and 5")
      .max(5, "rate must be between 1 and 5"),
    comment: z.string().trim().optional().nullable(),
  }),
});

const optionalShipingPriceSchema = z.preprocess((val) => {
  if (val === undefined || val === null || val === "") return val === "" ? null : val;
  if (typeof val === "string") return Number(val);
  return val;
}, z.number({ invalid_type_error: "shiping_price must be a valid number" }).refine((v) => !Number.isNaN(v) && v >= 0, { message: "shiping_price must be a non-negative number" }).optional().nullable());

const editOrderItemSchema = z
  .object({
    product_id: z.string().uuid("Invalid product_id").optional(),
    bundle_id: z.string().uuid("Invalid bundle_id").optional(),
    value_ids: z.array(z.string().uuid("Invalid value_id")).optional().default([]),
    quantity: z.coerce
      .number({ invalid_type_error: "quantity must be a number" })
      .int("quantity must be an integer")
      .min(1, "quantity must be at least 1"),
  })
  .refine((data) => Boolean(data.product_id) !== Boolean(data.bundle_id), {
    message: "Provide either product_id or bundle_id for each item",
  });

export const updateCustomerOrderSchema = z.object({
  params: z.object({
    id: z
      .string({ required_error: "Order number or ID is required" })
      .trim()
      .min(1, "Order number or ID is required"),
  }),
  query: z.object({
    lang: z.string().trim().min(1).optional(),
  }),
  body: z.object({
    status: z.enum(["canceled"]).optional(),
    reject_reason: z.string().trim().optional().nullable(),
    items: z.array(editOrderItemSchema).min(1, "items must contain at least one item").optional(),
    address_id: z.string().uuid("Invalid address_id").optional(),
    payment_method: z.string().trim().min(1, "payment_method cannot be empty").optional(),
    payment_method_id: z.string().uuid("Invalid payment_method_id").optional().nullable(),
    receipt: z.string().trim().optional().nullable(),
    shiping: z.union([z.boolean(), z.string(), z.number()]).optional().nullable(),
    shiping_price: optionalShipingPriceSchema,
  }),
});
