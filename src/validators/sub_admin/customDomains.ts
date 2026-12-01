import z from "zod";

export const assignCustomDomainSchema = z.object({
  body: z.object({
    custom_domain: z
      .string({ required_error: "custom_domain is required" })
      .trim()
      .min(1, "custom_domain is required"),
  }),
});

export const customDomainIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Tenant ID is required" }).uuid("Invalid tenant ID"),
  }),
});
