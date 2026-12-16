import z from "zod";

const priceSchema = z.preprocess(
  (val) => {
    if (typeof val === "string" && val.trim() !== "") return Number(val);
    return val;
  },
  z
    .number({
      required_error: "Price is required",
      invalid_type_error: "Price must be a valid number",
    })
    .refine((v) => !Number.isNaN(v) && v >= 0, {
      message: "Price must be a non-negative number",
    })
);

export const createZoneSchema = z.object({
  body: z.object({
    name: z.array(z.string()).min(1, "At least one zone name is required"),
    city_id: z.string({ required_error: "City ID is required" }).uuid("Invalid city ID"),
    price: priceSchema,
    status: z.boolean().optional(),
  }),
});

export const updateZoneSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Zone ID is required" }).uuid("Invalid zone ID"),
  }),
  body: z.object({
    name: z.array(z.string()).min(1).optional(),
    city_id: z.string().uuid().optional(),
    price: priceSchema.optional(),
    status: z.boolean().optional(),
  }),
});

export const zoneIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Zone ID is required" }).uuid("Invalid zone ID"),
  }),
});
