import z from "zod";

const numericSchema = z.preprocess((val) => {
  if (val === undefined || val === null || val === "") return val;
  if (typeof val === "string") return Number(val);
  return val;
}, z.number({ invalid_type_error: "Must be a valid number" }));

const optionalNumericSchema = z.preprocess((val) => {
  if (val === undefined || val === null || val === "") return undefined;
  if (typeof val === "string") return Number(val);
  return val;
}, z.number({ invalid_type_error: "Must be a valid number" }).optional().nullable());

const guestAddressSchema = z.object({
  city_id: z.string({ required_error: "city_id is required" }).uuid("Invalid city_id"),
  zone_id: z.string({ required_error: "zone_id is required" }).uuid("Invalid zone_id"),
  building_num: z
    .string({ required_error: "building_num is required" })
    .trim()
    .min(1, "building_num is required"),
  floor: z.string({ required_error: "floor is required" }).trim().min(1, "floor is required"),
  address: z.string({ required_error: "address is required" }).trim().min(1, "address is required"),
  street: z.string({ required_error: "street is required" }).trim().min(1, "street is required"),
  lat: optionalNumericSchema.refine(
    (v) => v === undefined || v === null || (!Number.isNaN(v) && v >= -90 && v <= 90),
    {
      message: "lat must be a valid latitude between -90 and 90",
    }
  ),
  lng: optionalNumericSchema.refine(
    (v) => v === undefined || v === null || (!Number.isNaN(v) && v >= -180 && v <= 180),
    {
      message: "lng must be a valid longitude between -180 and 180",
    }
  ),
  additional_data: z.string().optional().nullable(),
});

export const checkoutSchema = z.object({
  body: z.object({
    payment_method: z
      .string({ required_error: "payment_method is required" })
      .trim()
      .min(1, "payment_method is required"),
    payment_method_id: z.string().uuid("Invalid payment_method_id").optional().nullable(),
    receipt: z.string().optional().nullable(),
    shiping: z.union([z.boolean(), z.string(), z.number()]).optional().nullable(),
    shiping_price: numericSchema
      .refine((v) => v === undefined || v === null || (typeof v === "number" && !Number.isNaN(v) && v >= 0), {
        message: "shiping_price must be a non-negative number",
      })
      .optional()
      .nullable(),
    address_id: z.string().uuid("Invalid address_id").optional().nullable(),
    address: guestAddressSchema.optional().nullable(),
    customer_name: z.string().trim().optional().nullable(),
    customer_phone: z.string().trim().optional().nullable(),
    customer_whats_app: z.string().trim().optional().nullable(),
    wallet_phone: z.string().trim().optional().nullable(),
    unique_key: z.string().trim().min(1).optional().nullable(),
  }),
  query: z.object({
    unique_key: z.string().trim().min(1).optional(),
    lang: z.string().trim().min(1).optional(),
  }),
});
