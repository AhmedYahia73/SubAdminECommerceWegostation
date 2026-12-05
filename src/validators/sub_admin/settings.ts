import z from "zod";

export const upsertSettingsSchema = z.object({
  body: z.object({
    whatsapp: z.string().trim().optional().nullable(),
    instagram: z.string().trim().optional().nullable(),
    tiktok: z.string().trim().optional().nullable(),
    facebook: z.string().trim().optional().nullable(),
    brand_name: z.record(z.string()).optional().nullable(),
    logo: z.string().trim().optional().nullable(),
    lat: z.union([z.number(), z.string()]).optional().nullable(),
    lng: z.union([z.number(), z.string()]).optional().nullable(),
    address: z.string().trim().optional().nullable(),
    review_active: z.boolean().optional(),
    currency: z.string().trim().max(20).optional().nullable(),
  }),
});
