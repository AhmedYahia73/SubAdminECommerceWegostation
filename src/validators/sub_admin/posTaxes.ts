import z from "zod";

export const createPosTaxSchema = z.object({
  body: z.object({
    name: z.record(z.string().min(1)),
    type: z.enum(["percentage", "value"]),
    amount: z.coerce.number().positive("amount must be greater than 0"),
    branch_ids: z.array(z.string().uuid()).optional().default([]),
    product_ids: z.array(z.string().uuid()).optional().default([]),
    bundle_ids: z.array(z.string().uuid()).optional().default([]),
    status: z.boolean().optional().default(true),
  }),
});

export const updatePosTaxSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    name: z.record(z.string().min(1)).optional(),
    type: z.enum(["percentage", "value"]).optional(),
    amount: z.coerce.number().positive("amount must be greater than 0").optional(),
    branch_ids: z.array(z.string().uuid()).optional(),
    product_ids: z.array(z.string().uuid()).optional(),
    bundle_ids: z.array(z.string().uuid()).optional(),
    status: z.boolean().optional(),
  }),
});

export const posTaxIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});
