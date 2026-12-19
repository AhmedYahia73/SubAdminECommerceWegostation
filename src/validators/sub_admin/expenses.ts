import z from "zod";

export const createExpenseSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(255),
      nameAr: z.string().trim().min(1).max(255),
      expenseCategoryId: z.string().trim().min(1),
      amount: z.number().gt(0),
      pointOfSaleId: z.string().trim().min(1),
      cashierShiftId: z.string().trim().min(1),
      cashierId: z.string().trim().min(1),
      financialAccountId: z.string().trim().min(1),
      note: z.string().trim().optional().nullable(),
    })
    .strict(),
});

export const updateExpenseSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      nameAr: z.string().trim().min(1).max(255).optional(),
      expenseCategoryId: z.string().trim().min(1).optional(),
      amount: z.number().gt(0).optional(),
      pointOfSaleId: z.string().trim().min(1).optional(),
      cashierShiftId: z.string().trim().min(1).optional(),
      cashierId: z.string().trim().min(1).optional(),
      financialAccountId: z.string().trim().min(1).optional(),
      note: z.string().trim().optional().nullable(),
    })
    .strict(),
});
