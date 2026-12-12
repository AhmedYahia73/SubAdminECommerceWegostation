import z from "zod";

const booleanField = z
  .preprocess((val) => {
    if (val === undefined || val === null || val === "") return undefined;
    if (typeof val === "string") {
      if (val === "true" || val === "1") return true;
      if (val === "false" || val === "0") return false;
    }
    return val;
  }, z.boolean())
  .optional();

const optionalLogoField = z.preprocess(
  (val) => {
    if (val === undefined || val === null || val === "") return undefined;
    if (typeof val === "string") return val.trim() || undefined;
    return val;
  },
  z.string().min(1).optional()
);

const multilingualNameSchema = z.preprocess(
  (val) => {
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
        try {
          return JSON.parse(trimmed);
        } catch {
          return val;
        }
      }
    }
    return val;
  },
  z.union([
    z
      .string({ required_error: "Cash name is required" })
      .trim()
      .min(1, "Cash name cannot be empty")
      .transform((val) => ({ en: val, ar: val })),
    z.record(z.string(), z.string()).refine(
      (obj) => Object.keys(obj).length > 0 && Object.values(obj).some((v) => v.trim().length > 0),
      { message: "At least one language is required for cash name" }
    ),
  ])
);

export const createCashSchema = z.object({
  body: z.object({
    name: multilingualNameSchema,
    status: booleanField,
    logo: optionalLogoField,
  }),
});

export const updateCashSchema = z.object({
  body: z.object({
    name: multilingualNameSchema.optional(),
    status: booleanField,
    logo: optionalLogoField,
  }),
});
