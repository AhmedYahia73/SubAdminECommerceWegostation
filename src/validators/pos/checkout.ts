import z from "zod";

const paymentLineSchema = z.object({
  method: z.enum(["cash", "visa"]),
  financialAccountId: z.string().uuid(),
  amount: z.coerce.number().positive("Payment amount must be greater than 0"),
});

const serialLineSchema = z.object({
  orderProductId: z.string().uuid(),
  serials: z.array(z.string().trim().min(1)),
});

export const posInstallmentPreviewSchema = z.object({
  body: z.object({
    unique_key: z.string({ required_error: "unique_key is required" }).trim().min(1),
    customer_id: z.string({ required_error: "customer_id is required" }).uuid(),
    downPayment: z.coerce.number().min(0),
    months: z.coerce.number().int().min(1),
  }),
});

export const posCheckoutSchema = z.object({
  body: z.object({
    unique_key: z.string({ required_error: "unique_key is required" }).trim().min(1),
    paymentType: z.enum(["full", "installment", "due"]),
    customer_id: z.string().uuid().nullable().optional(),
    downPayment: z.coerce.number().min(0).optional(),
    months: z.coerce.number().int().min(1).optional(),
    payments: z.array(paymentLineSchema).optional().default([]),
    serials: z.array(serialLineSchema).optional().default([]),
  }),
});

export const posPayDueOrderSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    payments: z.array(paymentLineSchema).min(1, "At least one payment line is required"),
  }),
});
