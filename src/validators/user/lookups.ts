import z from "zod";

export const userLangQuerySchema = z.object({
  query: z.object({
    lang: z.string().min(1).optional(),
  }),
});

export const userZonesQuerySchema = z.object({
  query: z.object({
    city_id: z.string().uuid("Invalid city_id").optional(),
    lang: z.string().min(1).optional(),
  }),
});
