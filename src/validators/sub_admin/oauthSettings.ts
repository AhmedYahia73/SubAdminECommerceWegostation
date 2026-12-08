import z from "zod";

export const upsertGoogleAuthSettingsSchema = z.object({
  body: z.object({
    client_id: z
      .string({ required_error: "client_id is required" })
      .trim()
      .min(1, "client_id is required"),
    client_secret: z
      .string({ required_error: "client_secret is required" })
      .trim()
      .min(1, "client_secret is required"),
    status: z.boolean().optional(),
  }),
});

export const upsertAppleAuthSettingsSchema = z.object({
  body: z.object({
    client_id: z
      .string({ required_error: "client_id is required" })
      .trim()
      .min(1, "client_id is required"),
    team_id: z
      .string({ required_error: "team_id is required" })
      .trim()
      .min(1, "team_id is required"),
    key_id: z
      .string({ required_error: "key_id is required" })
      .trim()
      .min(1, "key_id is required"),
    private_key: z
      .string({ required_error: "private_key is required" })
      .trim()
      .min(1, "private_key is required"),
    status: z.boolean().optional(),
  }),
});
