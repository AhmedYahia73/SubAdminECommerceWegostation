import z from "zod";

const arrayDataSchema = z.preprocess((val) => {
  if (typeof val === "string") {
    try {
      return JSON.parse(val);
    } catch {
      return val;
    }
  }
  return val;
}, z.array(z.any()));

const booleanStatusSchema = z.preprocess((val) => {
  if (typeof val === "string") {
    const lower = val.trim().toLowerCase();
    if (lower === "true" || lower === "1") return true;
    if (lower === "false" || lower === "0") return false;
  }
  return val;
}, z.boolean());

export const upsertSectionSchema = z.object({
  body: z.object({
    name: z.string({ required_error: "Section name is required" }).trim().min(1, "Section name is required"),
    data: arrayDataSchema.optional(),
    status: booleanStatusSchema.optional(),
  }),
});

export const sectionIdentifierParamSchema = z.object({
  params: z.object({
    identifier: z.string({ required_error: "Section identifier is required" }).trim().min(1, "Section identifier is required"),
  }),
});
