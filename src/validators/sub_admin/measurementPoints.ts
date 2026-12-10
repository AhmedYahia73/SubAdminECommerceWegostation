import z from "zod";

export const createMeasurementPointSchema = z.object({
  body: z.object({
    name: z
      .record(z.string())
      .refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
        message: "At least the primary language name is required",
      }),
  }),
});

export const updateMeasurementPointSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Measurement point ID is required" }).uuid("Invalid measurement point ID"),
  }),
  body: z.object({
    name: z
      .record(z.string())
      .refine((obj) => Object.keys(obj).length > 0 && Object.values(obj)[0]?.trim().length > 0, {
        message: "At least the primary language name is required",
      })
      .optional(),
  }),
});

export const measurementPointIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Measurement point ID is required" }).uuid("Invalid measurement point ID"),
  }),
});
