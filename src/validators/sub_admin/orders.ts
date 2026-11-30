import z from "zod";

export const getOrdersQuerySchema = z.object({
  query: z.object({
    lang: z
      .string({ required_error: "lang is required" })
      .trim()
      .min(1, "lang is required"),
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    status: z
      .enum(["pending", "approve", "reject", "faild", "canceled", "returned"])
      .optional(),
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
  body: z.object({
    status: z.enum(["pending", "approve", "reject", "faild", "canceled", "returned"], {
      required_error: "status is required",
    }),
  }),
});
