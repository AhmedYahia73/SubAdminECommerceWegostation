import z from "zod";

export const previewStockingSchema = z.object({
  body: z.object({
    type: z.enum(["full", "partial"]),
    branchId: z.string().trim().min(1).optional().nullable(),
    warehouseId: z.string().trim().min(1).optional().nullable(),
    productIds: z.array(z.string().trim().min(1)).optional(),
  }),
});

export const confirmStockingSchema = z.object({
  body: z.object({
    type: z.enum(["full", "partial"]),
    branchId: z.string().trim().min(1).optional().nullable(),
    warehouseId: z.string().trim().min(1).optional().nullable(),
    showedStock: z.number().min(0).optional().nullable(),
    hideStock: z.number().min(0).optional().nullable(),
    supplierId: z.string().trim().min(1).optional().nullable(),
    lines: z
      .array(
        z.object({
          productId: z.string().trim().min(1),
          productValueId: z.string().trim().min(1).optional().nullable(),
          systemQty: z.number().min(0),
          countedQty: z.number().min(0),
          serials: z.array(z.string()).optional(),
          adjustment: z.enum(["none", "purchase", "edit", "waste"]),
          note: z.string().trim().optional().nullable(),
          cost: z.number().min(0).optional().nullable(),
        })
      )
      .min(1),
  }),
});
