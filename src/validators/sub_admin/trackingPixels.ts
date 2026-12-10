import z from "zod";

export const upsertFacebookPixelSchema = z.object({
  body: z.object({
    pixel_id: z
      .string({ required_error: "pixel_id is required" })
      .trim()
      .min(1, "pixel_id is required"),
    status: z.boolean().optional(),
  }),
});

export const upsertTiktokPixelSchema = z.object({
  body: z.object({
    pixel_id: z
      .string({ required_error: "pixel_id is required" })
      .trim()
      .min(1, "pixel_id is required"),
    access_token: z.string().trim().nullable().optional(),
    status: z.boolean().optional(),
  }),
});

export const upsertGoogleAnalyticsSchema = z.object({
  body: z.object({
    tracking_id: z
      .string({ required_error: "tracking_id is required" })
      .trim()
      .min(1, "tracking_id is required"),
    analytics_property_id: z
      .string({ required_error: "analytics_property_id is required" })
      .trim()
      .min(1, "analytics_property_id is required"),
    status: z.boolean().optional(),
  }),
});
