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

export const createCashSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: "Cash name is required" })
      .trim()
      .min(1, "Cash name cannot be empty"),
    status: booleanField,
    logo: optionalLogoField,
  }),
});

export const updateCashSchema = z.object({
  body: z.object({
    name: z
      .string()
      .trim()
      .min(1, "Cash name cannot be empty")
      .optional(),
    status: booleanField,
    logo: optionalLogoField,
  }),
});
