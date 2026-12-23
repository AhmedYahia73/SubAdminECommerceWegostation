import z from "zod";

export const getNotificationsQuerySchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    type: z.enum(["order", "low_stock", "expiry_warning", "expired", "general"]).optional(),
  }),
});

export const notificationIdParamSchema = z.object({
  params: z.object({
    id: z.string({ required_error: "Notification ID is required" }).uuid("Invalid notification ID"),
  }),
});

export const deleteNotificationsSchema = z.object({
  body: z
    .object({
      ids: z.array(z.string().uuid("Invalid notification ID")).optional(),
    })
    .optional(),
});
