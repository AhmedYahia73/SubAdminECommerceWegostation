import z from "zod";

export const createContactSchema = z.object({
  body: z.object({
    f_name: z
      .string({ required_error: "First name is required" })
      .trim()
      .min(1, "First name is required")
      .max(255, "First name must not exceed 255 characters"),
    l_name: z
      .string({ required_error: "Last name is required" })
      .trim()
      .min(1, "Last name is required")
      .max(255, "Last name must not exceed 255 characters"),
    phone: z
      .string({ required_error: "Phone is required" })
      .trim()
      .min(1, "Phone is required")
      .max(50, "Phone must not exceed 50 characters"),
    email: z
      .string({ required_error: "Email is required" })
      .trim()
      .email("Invalid email address")
      .max(255, "Email must not exceed 255 characters"),
    title: z
      .string({ required_error: "Title is required" })
      .trim()
      .min(1, "Title is required")
      .max(255, "Title must not exceed 255 characters"),
    message: z
      .string({ required_error: "Message is required" })
      .trim()
      .min(1, "Message is required"),
  }),
});
