import z from "zod";
import { META_DATE_PRESETS } from "../../services/metaAdsService";

const dateStringRegex = /^\d{4}-\d{2}-\d{2}$/;

export const upsertMetaAdsSchema = z.object({
  body: z.object({
    ad_account_id: z
      .string({ required_error: "Meta Ad Account ID is required" })
      .trim()
      .min(1, "Meta Ad Account ID is required"),
    access_token: z
      .string({ required_error: "Meta Access Token is required" })
      .trim()
      .min(1, "Meta Access Token is required"),
    app_id: z.string().trim().optional().nullable(),
    app_secret: z.string().trim().optional().nullable(),
    pixel_id: z.string().trim().optional().nullable(),
    api_version: z
      .string()
      .trim()
      .regex(/^v?\d+\.\d+$/, "api_version must be in format like v21.0")
      .optional(),
    status: z
      .preprocess(
        (val) => (typeof val === "string" ? val === "true" || val === "1" : val),
        z.boolean()
      )
      .optional(),
  }),
});

export const getMetaAdsInsightsSchema = z.object({
  query: z
    .object({
      date_preset: z.enum(META_DATE_PRESETS).optional(),
      since: z
        .string()
        .trim()
        .regex(dateStringRegex, "since must be in YYYY-MM-DD format")
        .optional(),
      until: z
        .string()
        .trim()
        .regex(dateStringRegex, "until must be in YYYY-MM-DD format")
        .optional(),
      level: z.enum(["account", "campaign", "adset", "ad"]).optional(),
      time_increment: z.string().trim().min(1).max(20).optional(),
      conversion_action: z.string().trim().min(1).max(100).optional(),
    })
    .refine(
      (q) => (q.since && q.until) || (!q.since && !q.until),
      {
        message: "Both since and until must be provided together",
        path: ["since"],
      }
    )
    .refine(
      (q) => !q.since || !q.until || q.since <= q.until,
      {
        message: "since date must be earlier than or equal to until date",
        path: ["until"],
      }
    ),
});
