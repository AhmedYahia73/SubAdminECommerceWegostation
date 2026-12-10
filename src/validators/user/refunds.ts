import z from "zod";

const refundProductItemSchema = z
  .object({
    product_id: z.string().uuid("Invalid product_id").optional().nullable(),
    bundle_id: z.string().uuid("Invalid bundle_id").optional().nullable(),
    values_ids: z.array(z.string().uuid("Invalid value_id")).default([]),
    quantity: z.coerce.number().int().min(1, "quantity must be at least 1").default(1),
  })
  .superRefine((item, ctx) => {
    const hasProduct = Boolean(item.product_id);
    const hasBundle = Boolean(item.bundle_id);

    if (!hasProduct && !hasBundle) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["product_id"],
        message: "product_id is required when bundle_id is null",
      });
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["bundle_id"],
        message: "bundle_id is required when product_id is null",
      });
    } else if (hasProduct && hasBundle) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["bundle_id"],
        message: "Provide either product_id or bundle_id, not both",
      });
    }
  });

export const createUserRefundSchema = z.object({
  body: z.object({
    order_id: z
      .string({ required_error: "order_id is required" })
      .uuid("Invalid order_id"),
    reasons: z
      .string({ required_error: "reasons is required" })
      .trim()
      .min(1, "reasons is required"),
    refundProduct: z
      .array(refundProductItemSchema, {
        required_error: "refundProduct is required",
      })
      .min(1, "At least one product or bundle is required"),
  }),
});

export const getUserRefundsQuerySchema = z.object({
  query: z.object({
    lang: z.string().trim().min(1).optional(),
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    status: z.enum(["pending", "approve", "reject"]).optional(),
    order_id: z.string().uuid("Invalid order_id").optional(),
  }),
});

export const getUserRefundByIdSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Refund ID is required" }).uuid("Invalid refund ID"),
  }),
  query: z.object({
    lang: z.string().trim().min(1).optional(),
  }),
});
