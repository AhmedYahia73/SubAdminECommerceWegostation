import z from "zod";

export const upsertThemeSchema = z.object({
  body: z.object({
    name: z.string({ required_error: "Theme name is required" }).trim().min(1, "Theme name is required"),
  }),
});
