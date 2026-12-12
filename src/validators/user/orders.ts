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
