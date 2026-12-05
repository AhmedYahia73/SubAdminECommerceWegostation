import z from "zod";
import { BOOSTA_SHIPPING_STATUSES } from "../../models/tenant/orders";

const dateStringSchema = z
  .string()
  .trim()
  .min(1)
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: "Invalid date/datetime format",
  });

const orderFilterFields = {
  lang: z
    .string({ required_error: "lang is required" })
    .trim()
    .min(1, "lang is required"),
  page: z.string().regex(/^\d+$/).optional(),
  limit: z.string().regex(/^\d+$/).optional(),
  date_from: dateStringSchema.optional(),
  date_to: dateStringSchema.optional(),
  search: z.string().trim().optional(),
  customer_id: z.string().uuid("Invalid customer_id").optional(),
  payment_method: z.string().trim().min(1).optional(),
  payment_method_id: z.string().uuid("Invalid payment_method_id").optional(),
};

export const getOrdersQuerySchema = z.object({
  query: z.object({
    ...orderFilterFields,
    status: z
      .enum(["pending", "confirmed", "approve", "reject", "canceled", "returned", "out_for_deliver", "delivered"])
      .optional(),
  }),
});

export const getOrdersByStatusQuerySchema = z.object({
  query: z.object(orderFilterFields),
});

export const getOrderListsQuerySchema = z.object({
  query: z.object({
    lang: z.string().trim().min(1).optional(),
  }),
});

export const getOrderByIdSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Order ID is required" }).uuid("Invalid order ID"),
  }),
  query: z.object({
    lang: z
      .string({ required_error: "lang is required" })
      .trim()
      .min(1, "lang is required"),
  }),
});

export const updateOrderStatusSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Order ID is required" }).uuid("Invalid order ID"),
  }),
  body: z
    .object({
      status: z.enum(
        ["pending", "confirmed", "approve", "reject", "faild", "canceled", "returned", "out_for_deliver", "delivered"],
        {
          required_error: "status is required",
        }
      ),
      reject_reason: z.string().trim().optional().nullable(),
    })
    .superRefine((data, ctx) => {
      if (
        (data.status === "canceled" || data.status === "reject") &&
        (!data.reject_reason || data.reject_reason.trim().length === 0)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["reject_reason"],
          message: "reject_reason is required when status is canceled or reject",
        });
      }
    }),
});

export const updateOrderShippingStatusSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Order ID is required" }).uuid("Invalid order ID"),
  }),
  body: z.object({
    shiping_status: z.enum(BOOSTA_SHIPPING_STATUSES, {
      required_error: "shiping_status is required",
    }),
  }),
});
