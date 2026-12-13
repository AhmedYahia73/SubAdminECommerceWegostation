import z from "zod";

export const createCustomLabelSchema = z.object({
  body: z.object({
    name: z
      .record(z.string())
      .refine(
        (obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0,
        {
          message: "At least the primary language name is required",
        }
      ),
    status: z.boolean().optional(),
  }),
});

export const updateCustomLabelSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Custom label ID is required" }).uuid("Invalid custom label ID"),
  }),
  body: z.object({
    name: z
      .record(z.string())
      .refine(
        (obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0,
        {
          message: "At least the primary language name is required",
        }
      )
      .optional(),
    status: z.boolean().optional(),
  }),
});

export const customLabelIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Custom label ID is required" }).uuid("Invalid custom label ID"),
  }),
});
