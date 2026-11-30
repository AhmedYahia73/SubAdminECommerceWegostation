import z from "zod";

export const userAddressesQuerySchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    lang: z.string().min(1).optional(),
  }),
});

export const userAddressIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Address ID is required" }).uuid("Invalid address ID"),
  }),
  query: z.object({
    lang: z.string().min(1).optional(),
  }),
});

export const userCreateAddressSchema = z.object({
  body: z.object({
    city_id: z.string({ required_error: "City ID is required" }).uuid("Invalid city ID"),
    zone_id: z.string({ required_error: "Zone ID is required" }).uuid("Invalid zone ID"),
    building_num: z.string().optional().nullable(),
    floor: z.string().optional().nullable(),
    address: z.string({ required_error: "Address is required" }).trim().min(1, "Address is required"),
    street: z.string().optional().nullable(),
    additional_data: z.string().optional().nullable(),
    lat: z.union([z.number(), z.string()]).optional().nullable(),
    lng: z.union([z.number(), z.string()]).optional().nullable(),
  }),
  query: z.object({
    lang: z.string().min(1).optional(),
  }),
});

export const userUpdateAddressSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Address ID is required" }).uuid("Invalid address ID"),
  }),
  body: z.object({
    city_id: z.string().uuid("Invalid city ID").optional(),
    zone_id: z.string().uuid("Invalid zone ID").optional(),
    building_num: z.string().optional().nullable(),
    floor: z.string().optional().nullable(),
    address: z.string().trim().min(1, "Address cannot be empty").optional(),
    street: z.string().optional().nullable(),
    additional_data: z.string().optional().nullable(),
    lat: z.union([z.number(), z.string()]).optional().nullable(),
    lng: z.union([z.number(), z.string()]).optional().nullable(),
  }),
  query: z.object({
    lang: z.string().min(1).optional(),
  }),
});
