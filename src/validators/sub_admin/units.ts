import z from "zod";

export const createUnitSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1, "name is required").max(255),
      nameAr: z.string().trim().min(1, "nameAr is required").max(255),
      abbreviation: z.string().trim().min(1, "abbreviation is required").max(50),
      baseUnitId: z.string().trim().min(1).optional().nullable(),
      value: z.number().gt(0).optional().nullable(),
      operator: z.enum(["multiply", "divide"]).optional().nullable(),
      note: z.string().trim().optional().nullable(),
    })
    .strict(),
});

export const updateUnitSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      nameAr: z.string().trim().min(1).max(255).optional(),
      abbreviation: z.string().trim().min(1).max(50).optional(),
      baseUnitId: z.string().trim().min(1).optional().nullable(),
      value: z.number().gt(0).optional().nullable(),
      operator: z.enum(["multiply", "divide"]).optional().nullable(),
      note: z.string().trim().optional().nullable(),
    })
    .strict(),
});
