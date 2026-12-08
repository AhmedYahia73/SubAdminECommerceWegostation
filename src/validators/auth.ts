import z from "zod";

export const loginSchema = z.object({
  body: z
    .object({
      email: z.string().email("Invalid email format").optional(),
      phone: z.string().min(1, "Phone cannot be empty").optional(),
      identifier: z.string().min(1, "Identifier cannot be empty").optional(),
      password: z
        .string({ required_error: "Password is required" })
        .min(1, "Password is required"),
    })
    .refine((data) => data.email || data.phone || data.identifier, {
      message: "Either email, phone, or identifier is required",
      path: ["email"],
    }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: "Email is required" })
      .trim()
      .email("Invalid email format"),
  }),
});

export const verifyResetCodeSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: "Email is required" })
      .trim()
      .email("Invalid email format"),
    code: z
      .string({ required_error: "Code is required" })
      .trim()
      .min(4, "Code is required")
      .max(20, "Invalid code"),
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: "Email is required" })
      .trim()
      .email("Invalid email format"),
    code: z
      .string({ required_error: "Code is required" })
      .trim()
      .min(4, "Code is required")
      .max(20, "Invalid code"),
    new_password: z
      .string({ required_error: "New password is required" })
      .min(6, "Password must be at least 6 characters long"),
  }),
});