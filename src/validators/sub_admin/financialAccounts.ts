import z from "zod";

const numFromForm = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v),
  z.number().min(0, "startCash must be 0 or more")
);

export const createFinancialAccountSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1, "name is required").max(255),
      nameAr: z.string().trim().min(1, "nameAr is required").max(255),
      startCash: numFromForm,
      icon: z.string().trim().optional().nullable(),
      status: z.enum(["active", "inactive"]),
    })
    .strict(),
});

export const updateFinancialAccountSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      nameAr: z.string().trim().min(1).max(255).optional(),
      startCash: numFromForm.optional(),
      icon: z.string().trim().optional().nullable(),
      status: z.enum(["active", "inactive"]).optional(),
    })
    .strict(),
});
