import z from "zod";

export const createWarehouseSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1, "name is required").max(255),
      nameAr: z.string().trim().min(1, "nameAr is required").max(255),
      branchIds: z.array(z.string().trim().min(1)),
      status: z.enum(["active", "inactive"]),
    })
    .strict(),
});

export const updateWarehouseSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      nameAr: z.string().trim().min(1).max(255).optional(),
      branchIds: z.array(z.string().trim().min(1)).optional(),
      status: z.enum(["active", "inactive"]).optional(),
    })
    .strict(),
});
