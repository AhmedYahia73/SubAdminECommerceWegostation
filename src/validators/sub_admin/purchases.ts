import z from "zod";

const lineSchema = z.object({
  productId: z.string().trim().min(1),
  productValueId: z.string().trim().min(1).optional().nullable(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  quantity: z.number().gt(0),
  serials: z.array(z.string()).optional(),
  cost: z.number().min(0),
  discount: z.number().min(0).optional(),
  tax: z.number().min(0).optional(),
});

const paymentSchema = z.object({
  financialAccountId: z.string().trim().min(1),
  amount: z.number().gt(0),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const createPurchaseSchema = z.object({
  body: z.object({
    warehouseId: z.string().trim().min(1).optional().nullable(),
    branchId: z.string().trim().min(1).optional().nullable(),
    supplierId: z.string().trim().min(1),
    paymentType: z.enum(["full", "partial", "later"]),
    generalTaxRate: z.number().min(0).max(100).optional().nullable(),
    generalDiscount: z.number().min(0).optional(),
    shippingCost: z.number().min(0).optional(),
    payments: z.array(paymentSchema).default([]),
    lines: z.array(lineSchema).min(1),
    receiptImage: z.string().trim().optional().nullable(),
    note: z.string().trim().optional().nullable(),
  }),
});

export const updatePurchaseSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: createPurchaseSchema.shape.body,
});
