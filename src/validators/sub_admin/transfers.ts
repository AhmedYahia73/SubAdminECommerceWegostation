import z from "zod";

export const createTransferSchema = z.object({
  body: z.object({
    fromType: z.enum(["warehouse", "branch"]),
    fromId: z.string().trim().min(1),
    toType: z.enum(["warehouse", "branch"]),
    toId: z.string().trim().min(1),
    reason: z.string().trim().min(1, "reason is required"),
    lines: z
      .array(
        z.object({
          productId: z.string().trim().min(1),
          productValueId: z.string().trim().min(1).optional().nullable(),
          quantity: z.number().gt(0),
          serials: z.array(z.string()).optional(),
        })
      )
      .min(1),
  }),
});
