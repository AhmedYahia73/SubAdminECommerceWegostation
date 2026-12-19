import z from "zod";

export const createExpenseCategorySchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(255),
      nameAr: z.string().trim().min(1).max(255),
      status: z.enum(["active", "inactive"]),
    })
    .strict(),
});

export const updateExpenseCategorySchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      nameAr: z.string().trim().min(1).max(255).optional(),
      status: z.enum(["active", "inactive"]).optional(),
    })
    .strict(),
});
