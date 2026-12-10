import z from "zod";

const dateStringSchema = z
  .string()
  .trim()
  .min(1)
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date/datetime format",
  });

export const getRefundsQuerySchema = z.object({
  query: z.object({
    lang: z.string().trim().min(1).optional(),
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    status: z.enum(["pending", "approve", "reject"]).optional(),
    date_from: dateStringSchema.optional(),
    date_to: dateStringSchema.optional(),
    search: z.string().trim().optional(),
    customer_id: z.string().uuid("Invalid customer_id").optional(),
    order_id: z.string().uuid("Invalid order_id").optional(),
  }),
});

export const getRefundByIdSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Refund ID is required" }).uuid("Invalid refund ID"),
  }),
  query: z.object({
    lang: z.string().trim().min(1).optional(),
  }),
});

export const updateRefundStatusSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Refund ID is required" }).uuid("Invalid refund ID"),
  }),
  body: z
    .object({
      status: z.enum(["approve", "reject"], {
        required_error: "status is required",
      }),
      reject_reason: z.string().trim().optional().nullable(),
    })
    .superRefine((data, ctx) => {
      if (
        data.status === "reject" &&
        (!data.reject_reason || data.reject_reason.trim().length === 0)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["reject_reason"],
          message: "reject_reason is required when status is reject",
        });
      }
    }),
});
