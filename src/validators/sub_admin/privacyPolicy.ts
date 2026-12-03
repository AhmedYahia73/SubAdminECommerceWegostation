import z from "zod";

export const upsertPrivacyPolicySchema = z.object({
  body: z.object({
    privacy: z.string().trim().optional().nullable(),
    policy: z.string().trim().optional().nullable(),
  }),
});
