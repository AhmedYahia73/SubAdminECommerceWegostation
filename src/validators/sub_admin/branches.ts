import z from "zod";

export const createBranchSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1, "name is required").max(255),
      nameAr: z.string().trim().min(1, "nameAr is required").max(255),
      financialAccountIds: z.array(z.string().trim().min(1)),
      status: z.enum(["active", "inactive"]),
      lat: z.number().optional().nullable(),
      lng: z.number().optional().nullable(),
      stock: z.never().optional(),
      showedStock: z.never().optional(),
      hideStock: z.never().optional(),
    })
    .strict()
    .refine(
      (d) => (d.lat == null && d.lng == null) || (d.lat != null && d.lng != null),
      { message: "Both lat and lng must be provided together, or neither" }
    ),
});

export const updateBranchSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      nameAr: z.string().trim().min(1).max(255).optional(),
      financialAccountIds: z.array(z.string().trim().min(1)).optional(),
      status: z.enum(["active", "inactive"]).optional(),
      lat: z.number().optional().nullable(),
      lng: z.number().optional().nullable(),
    })
    .strict()
    .refine(
      (d) =>
        (d.lat === undefined && d.lng === undefined) ||
        (d.lat === null && d.lng === null) ||
        (typeof d.lat === "number" && typeof d.lng === "number"),
      { message: "Both lat and lng must be provided together, or neither" }
    ),
});
