import z from "zod";

const optionalPassword = z.preprocess(
  (val) => (val === "" || val === null ? undefined : val),
  z.string().min(6, "Password must be at least 6 characters long").optional()
);

export const updateCustomerProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, "Name cannot be empty").optional(),
    phone: z.string().trim().min(1, "Phone cannot be empty").optional(),
    email: z.string().trim().email("Invalid email format").optional(),
    password: optionalPassword,
    image: z.string().optional().nullable(),
  }),
});
