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
    id: z.string({ required_error: "Order ID is required" }).uuid("Invalid order ID"),
  }),
  query: z.object({
    lang: z.string().trim().min(1).optional(),
  }),
});
