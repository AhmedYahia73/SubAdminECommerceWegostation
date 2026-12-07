import z from "zod";

const multilingualNameSchema = z.union([
  z.string().min(1, "Name is required").transform((val) => ({ en: val, ar: val })),
  z.record(z.string(), z.string()).refine(
    (obj) => Object.keys(obj).length > 0 && Object.values(obj).some((v) => v.trim().length > 0),
    { message: "At least one language is required for name" }
  ),
]);

const optionalIdField = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return val;
    const str = String(val).trim();
    return str === "" ? null : str;
  },
  z.string().optional().nullable()
);

export const createUpdatePaymobSchema = z.object({
  body: z
    .object({
      name: multilingualNameSchema,
      logo: z.preprocess(
        (val) => {
          if (val === undefined || val === null || val === "") return undefined;
          if (typeof val === "string") return val.trim() || undefined;
          return val;
        },
        z.string().min(1).optional()
      ),
      api_key: z.string({ required_error: "API key is required" }).min(1, "API key is required"),
      iframe_id: optionalIdField,
      iframid: optionalIdField,
      integration_id: optionalIdField,
      wallet_integration_id: optionalIdField,
      wallet_name: multilingualNameSchema.optional().nullable(),
      wallet_logo: z.preprocess(
        (val) => {
          if (val === undefined || val === null || val === "") return null;
          if (typeof val === "string") return val.trim() || null;
          return val;
        },
        z.string().min(1).nullable().optional()
      ),
      wallet_status: z
        .preprocess((val) => {
          if (val === undefined || val === null) return val;
          return typeof val === "string" ? val === "true" || val === "1" : Boolean(val);
        }, z.boolean())
        .optional(),
      hmac: z.string({ required_error: "HMAC is required" }).min(1, "HMAC is required"),
      type: z.enum(["test", "live"], { required_error: "Type must be test or live" }).default("test"),
      status: z
        .preprocess((val) => (typeof val === "string" ? val === "true" || val === "1" : val), z.boolean())
        .default(true),
    })
    .superRefine((data, ctx) => {
      const iframeId = data.iframe_id ?? data.iframid ?? null;
      const integrationId = data.integration_id ?? null;
      const walletIntegrationId = data.wallet_integration_id ?? null;

      if (iframeId && !integrationId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "integration_id is required when iframe_id is provided",
          path: ["integration_id"],
        });
      }
      if (integrationId && !iframeId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "iframe_id is required when integration_id is provided",
          path: ["iframe_id"],
        });
      }
      if (!walletIntegrationId && (!iframeId || !integrationId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Either card credentials (iframe_id & integration_id) or wallet_integration_id is required",
          path: ["wallet_integration_id"],
        });
      }
    }),
});
