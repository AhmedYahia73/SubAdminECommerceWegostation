import z from "zod";

const boolFromForm = z.preprocess(
  (v) => (v === "true" ? true : v === "false" ? false : v),
  z.boolean()
);

export const createCashierSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(255),
      phone: z.string().trim().min(1).max(50),
      password: z.string().min(4).max(255),
      docImage: z.union([z.array(z.string()), z.string()]).optional().nullable(),
      shiftId: z.string().trim().min(1).optional().nullable(),
      isManager: boolFromForm,
      reportAccess: z.enum(["full", "partial", "none"]),
      status: z.enum(["active", "inactive"]).optional(),
    })
    .strict(),
});

export const updateCashierSchema = z.object({
  params: z.object({ id: z.string().trim().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(255).optional(),
      phone: z.string().trim().min(1).max(50).optional(),
      password: z.string().min(4).max(255).optional(),
      docImage: z.union([z.array(z.string()), z.string()]).optional().nullable(),
      shiftId: z.string().trim().min(1).optional().nullable(),
      isManager: boolFromForm.optional(),
      reportAccess: z.enum(["full", "partial", "none"]).optional(),
      status: z.enum(["active", "inactive"]).optional(),
    })
    .strict(),
});
