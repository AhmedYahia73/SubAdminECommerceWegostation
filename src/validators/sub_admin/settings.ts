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
    stockPurchase: z.boolean().optional(),
    onlineWithPos: z.boolean().optional(),
    installmentInterestRate: z.coerce.number().min(0).max(100).optional(),
    installmentMinDownPaymentPercent: z.coerce.number().min(0).max(100).optional(),
    installmentMaxMonths: z.coerce.number().int().min(1).optional(),
    currency: z.string().trim().max(20).optional().nullable(),
    primaryColor: z.string().trim().min(1, "primaryColor is required").max(50),
    secondaryColor: z.string().trim().max(50).optional().nullable(),
  }),
});
