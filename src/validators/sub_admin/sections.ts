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

const objectSettingsSchema = z.preprocess((val) => {
  if (typeof val === "string") {
    try {
      return JSON.parse(val);
    } catch {
      return val;
    }
  }
  return val;
}, z.record(z.any()));

const numberOrderSchema = z.preprocess((val) => {
  if (val === undefined || val === null || val === "") return undefined;
  const num = Number(val);
  return Number.isNaN(num) ? val : num;
}, z.number().int());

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
    name: z.string().trim().optional(),
    type: z.string().trim().optional(),
    order: numberOrderSchema.optional(),
    settings: objectSettingsSchema.optional(),
    data: arrayDataSchema.optional(),
    status: booleanStatusSchema.optional(),
  }),
});

export const sectionIdentifierParamSchema = z.object({
  params: z.object({
    identifier: z.string().trim().min(1, "Section identifier is required"),
  }),
});
