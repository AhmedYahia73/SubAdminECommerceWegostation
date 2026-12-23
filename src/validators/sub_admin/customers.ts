import z from "zod";

export const createCustomerSchema = z.object({
  body: z.object({
    name: z.string({ required_error: "Name is required" }).min(1, "Name is required"),
    phone: z.string({ required_error: "Phone is required" }).min(1, "Phone is required"),
    whats_app: z.string().trim().optional().nullable(),
    email: z.string().email("Invalid email").optional().nullable(),
    address: z.string().trim().max(255).optional().nullable(),
    city_id: z.string().trim().min(1).max(36).optional().nullable(),
    note: z.string().trim().optional().nullable(),
    groupId: z.string().trim().min(1).optional().nullable(),
    order_num: z.coerce.number().int().optional(),
    order_sum: z.coerce.number().int().optional(),
    allowDue: z.boolean().optional(),
    allowInstallment: z.boolean().optional(),
    image: z.string().optional().nullable(),
    password: z.string().min(6, "Password must be at least 6 characters long").optional().nullable(),
  }),
});

export const updateCustomerSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Customer ID is required" }).uuid("Invalid customer ID"),
  }),
  body: z.object({
    name: z.string().min(1).optional(),
    phone: z.string().min(1).optional(),
    whats_app: z.string().trim().optional().nullable(),
    email: z.string().email("Invalid email").optional().nullable(),
    address: z.string().trim().max(255).optional().nullable(),
    city_id: z.string().trim().min(1).max(36).optional().nullable(),
    note: z.string().trim().optional().nullable(),
    groupId: z.string().trim().min(1).optional().nullable(),
    order_num: z.coerce.number().int().optional(),
    order_sum: z.coerce.number().int().optional(),
    allowDue: z.boolean().optional(),
    allowInstallment: z.boolean().optional(),
    image: z.string().optional().nullable(),
    password: z.string().min(6).optional().nullable(),
  }),
});

export const customerIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Customer ID is required" }).uuid("Invalid customer ID"),
  }),
});
