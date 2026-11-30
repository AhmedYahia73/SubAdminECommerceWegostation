import z from "zod";

const nullableUuidSchema = z.preprocess((val) => {
  if (val === undefined || val === null) return null;
  if (typeof val === "string" && val.trim() === "") return null;
  return val;
}, z.string().uuid("Invalid payment_method_id").nullable());

export const createUpgradeOrderSchema = z.object({
  body: z
    .object({
      payment_method_id: nullableUuidSchema.optional().default(null),
      payment_method: z.string().trim().optional().nullable(),
      receipt: z.string().trim().optional().nullable(),
    })
    .superRefine((data, ctx) => {
      if (!data.payment_method_id) {
        const pm = typeof data.payment_method === "string" ? data.payment_method.trim() : "";
        if (!pm) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["payment_method"],
            message: "payment_method is required when payment_method_id is null",
          });
        }
      }
    }),
});
