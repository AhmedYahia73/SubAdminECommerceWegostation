import z from "zod";

export const upsertTermsConditionsSchema = z.object({
  body: z.object({
    terms: z.string().trim().optional().nullable(),
    conditions: z.string().trim().optional().nullable(),
  }),
});
