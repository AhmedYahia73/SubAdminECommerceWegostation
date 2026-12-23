import z from "zod";

export const posLoginSchema = z.object({
  body: z.object({
    phone: z.string({ required_error: "Phone is required" }).trim().min(1),
    password: z.string({ required_error: "Password is required" }).min(1),
  }),
});

export const updatePosProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(255).optional(),
    phone: z.string().trim().min(1).max(50).optional(),
    currentPassword: z.string().min(1).optional(),
    password: z.string().min(6, "Password must be at least 6 characters").optional(),
  }),
});

export const startPosShiftSchema = z.object({
  body: z.object({
    pointOfSaleId: z.string({ required_error: "pointOfSaleId is required" }).uuid(),
    startingBalance: z.coerce.number().min(0, "startingBalance must be 0 or more"),
  }),
});

export const endPosShiftSchema = z.object({
  body: z.object({
    password: z.string({ required_error: "password is required" }).min(1),
    cashCollected: z.coerce.number().min(0, "cashCollected must be 0 or more"),
  }),
});

export const closeMainShiftSchema = z.object({
  body: z.object({
    pointOfSaleId: z.string().uuid().optional(),
  }),
});
