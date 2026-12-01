import z from "zod";

const dateStringSchema = z
  .string()
  .trim()
  .min(1)
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date/datetime format",
  });

export const getDashboardStatsQuerySchema = z.object({
  query: z.object({
    from: dateStringSchema.optional(),
    to: dateStringSchema.optional(),
    lang: z.string().trim().min(1).optional(),
  }),
});
