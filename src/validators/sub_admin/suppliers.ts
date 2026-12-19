import z from "zod";

export const createSupplierSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1, "name is required").max(255),
      phone: z.string().trim().min(1, "phone is required").max(50),
      companyName: z.string().trim().max(255).optional().nullable(),
      email: z.string().trim().email("Invalid email").max(255).optional().nullable(),
      address: z.string().trim().max(255).optional().nullable(),
      country: z.string().trim().max(100).optional().nullable(),
      city: z.string().trim().max(100).optional().nullable(),
      debit: z.number().min(0).optional(),
      credit: z.number().min(0).optional(),
    })
    .strict(),
});

export const updateSupplierSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      phone: z.string().trim().min(1).max(50).optional(),
      companyName: z.string().trim().max(255).optional().nullable(),
      email: z.string().trim().email("Invalid email").max(255).optional().nullable(),
      address: z.string().trim().max(255).optional().nullable(),
      country: z.string().trim().max(100).optional().nullable(),
      city: z.string().trim().max(100).optional().nullable(),
    })
    .strict(),
});
