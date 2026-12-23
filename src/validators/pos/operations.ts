import z from "zod";

export const posCreateReturnSchema = z.object({
  body: z.object({
    order_number: z.string({ required_error: "order_number is required" }).trim().min(1),
    financialAccountId: z.string({ required_error: "financialAccountId is required" }).uuid(),
    lines: z
      .array(
        z.object({
          orderProductId: z.string().uuid(),
          quantity: z.coerce.number().positive(),
          serials: z.array(z.string().trim().min(1)).optional().default([]),
        })
      )
      .min(1, "At least one return line is required"),
  }),
});

export const posCreateCustomerSchema = z.object({
  body: z.object({
    name: z.string({ required_error: "name is required" }).trim().min(1),
    phone: z.string({ required_error: "phone is required" }).trim().min(1),
    whats_app: z.string().trim().nullable().optional(),
    email: z.string().email().nullable().optional(),
    address: z.string().trim().max(255).nullable().optional(),
    city_id: z.string().uuid().nullable().optional(),
    groupId: z.string().uuid().nullable().optional(),
    note: z.string().trim().nullable().optional(),
  }),
});

export const posCreateExpenseSchema = z.object({
  body: z.object({
    name: z.string({ required_error: "name is required" }).trim().min(1),
    nameAr: z.string({ required_error: "nameAr is required" }).trim().min(1),
    expenseCategoryId: z.string({ required_error: "expenseCategoryId is required" }).uuid(),
    amount: z.coerce.number().positive("amount must be greater than 0"),
    financialAccountId: z.string({ required_error: "financialAccountId is required" }).uuid(),
    note: z.string().trim().nullable().optional(),
  }),
});

export const posCreateWasteSchema = z.object({
  body: z.object({
    productId: z.string({ required_error: "productId is required" }).uuid(),
    productValueId: z.string().uuid().nullable().optional(),
    quantity: z.coerce.number().positive("quantity must be greater than 0"),
    serials: z.array(z.string().trim().min(1)).optional().default([]),
    note: z.string().trim().nullable().optional(),
  }),
});

export const posUpdateOnlineOrderStatusSchema = z.object({
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    status: z.enum([
      "pending",
      "confirmed",
      "approve",
      "reject",
      "faild",
      "canceled",
      "returned",
      "out_for_deliver",
      "delivered",
    ]),
    reject_reason: z.string().trim().nullable().optional(),
  }),
});
