import z from "zod";

export const createUpdateBoostaSchema = z.object({
  body: z.object({
    api_key: z
      .string({ required_error: "Bosta API key is required" })
      .trim()
      .min(1, "Bosta API key is required"),
    business_location_id: z.string().trim().optional().nullable(),
    webhook_secret: z.string().trim().optional().nullable(),
    environment: z
      .enum(["Staging", "Live", "staging", "live"])
      .transform((val) => (val.toLowerCase() === "staging" ? "Staging" : "Live"))
      .optional(),
    status: z
      .preprocess(
        (val) => (typeof val === "string" ? val === "true" || val === "1" : val),
        z.boolean()
      )
      .default(true),
  }),
});
