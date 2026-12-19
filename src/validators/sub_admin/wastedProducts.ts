import z from "zod";

export const createWasteSchema = z.object({
  body: z.object({
    productId: z.string().trim().min(1),
    productValueId: z.string().trim().min(1).optional().nullable(),
    quantity: z.number().gt(0),
    serials: z.array(z.string()).optional(),
    branchId: z.string().trim().min(1).optional().nullable(),
    warehouseId: z.string().trim().min(1).optional().nullable(),
    note: z.string().trim().optional().nullable(),
  }),
});

export const updateWasteSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z.object({
    productId: z.string().trim().min(1).optional(),
    productValueId: z.string().trim().min(1).optional().nullable(),
    quantity: z.number().gt(0).optional(),
    serials: z.array(z.string()).optional(),
    branchId: z.string().trim().min(1).optional().nullable(),
    warehouseId: z.string().trim().min(1).optional().nullable(),
    note: z.string().trim().optional().nullable(),
  }),
});
