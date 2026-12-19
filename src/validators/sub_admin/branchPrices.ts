import z from "zod";

export const upsertBranchPriceSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      branchId: z.string().trim().min(1),
      price: z.number().min(0),
      active: z.boolean(),
      values: z
        .array(
          z.object({
            productValueId: z.string().trim().min(1),
            price: z.number().min(0),
          })
        )
        .optional(),
    })
    .strict(),
});
