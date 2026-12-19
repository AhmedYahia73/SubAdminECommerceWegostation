import z from "zod";

export const createCustomerGroupSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1, "name is required").max(255),
      status: z.enum(["active", "inactive"]),
      customerIds: z.array(z.string().trim().min(1)).optional(),
    })
    .strict(),
});

export const updateCustomerGroupSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      status: z.enum(["active", "inactive"]).optional(),
      customerIds: z.array(z.string().trim().min(1)).optional(),
    })
    .strict(),
});
