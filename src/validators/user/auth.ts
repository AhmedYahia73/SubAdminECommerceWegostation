import z from "zod";

export const customerSignupSchema = z.object({
  body: z.object({
    name: z.string({ required_error: "Name is required" }).trim().min(1, "Name is required"),
    phone: z.string({ required_error: "Phone is required" }).trim().min(1, "Phone is required"),
    whats_app: z.string().trim().optional().nullable(),
    email: z.string({ required_error: "Email is required" }).trim().email("Invalid email format"),
    password: z
      .string({ required_error: "Password is required" })
      .min(6, "Password must be at least 6 characters long"),
    image: z.string().optional().nullable(),
  }),
});

export const customerLoginSchema = z.object({
  body: z.object({
    email: z.string({ required_error: "Email is required" }).trim().email("Invalid email format"),
    password: z.string({ required_error: "Password is required" }).min(1, "Password is required"),
  }),
});

export const customerOAuthSchema = z.object({
  body: z.object({
    id_token: z
      .string({ required_error: "id_token is required" })
      .min(1, "id_token is required"),
    phone: z.string().trim().min(1, "Phone cannot be empty").optional(),
    name: z.string().trim().min(1, "Name cannot be empty").optional(),
  }),
});
