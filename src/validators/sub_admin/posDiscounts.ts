import z from "zod";

const ymdDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .nullable()
  .optional();

export const createPosDiscountSchema = z.object({
  body: z.object({
    name: z.record(z.string().min(1)),
    type: z.enum(["percentage", "value"]),
    amount: z.coerce.number().positive("amount must be greater than 0"),
    branch_ids: z.array(z.string().uuid()).optional().default([]),
    product_ids: z.array(z.string().uuid()).min(1, "At least one product_id is required"),
    start_date: ymdDate,
    end_date: ymdDate,
    status: z.boolean().optional().default(true),
  }),
});

export const updatePosDiscountSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    name: z.record(z.string().min(1)).optional(),
    type: z.enum(["percentage", "value"]).optional(),
    amount: z.coerce.number().positive("amount must be greater than 0").optional(),
    branch_ids: z.array(z.string().uuid()).optional(),
    product_ids: z.array(z.string().uuid()).min(1, "At least one product_id is required").optional(),
    start_date: ymdDate,
    end_date: ymdDate,
    status: z.boolean().optional(),
  }),
});

export const posDiscountIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
});
