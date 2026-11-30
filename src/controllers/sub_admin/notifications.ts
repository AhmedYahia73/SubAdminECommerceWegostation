import { Request, Response } from "express";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { notifications } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";

// 1. Fetch Notifications (Paginated, newest first)
export async function getAllNotifications(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getPaginationParams(req);

  const [countResult] = await db.select({ total: sql<number>`count(*)` }).from(notifications);
  const total = Number(countResult?.total || 0);

  const [unreadResult] = await db
    .select({ unread: sql<number>`count(*)` })
    .from(notifications)
    .where(eq(notifications.is_read, false));
  const unreadCount = Number(unreadResult?.unread || 0);

  const list = await db
    .select()
    .from(notifications)
    .orderBy(desc(notifications.createdAt))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      notifications: list,
      unread_count: unreadCount,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Mark all notifications as read (is_read = true)
export async function markAllNotificationsRead(req: Request, res: Response) {
  const db = req.db;

  await db
    .update(notifications)
    .set({ is_read: true })
    .where(eq(notifications.is_read, false));

  return SuccessResponse(res, { message: "All notifications marked as read" }, 200);
}

// 3. Delete single notification by ID
export async function deleteNotification(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const [existing] = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(eq(notifications.id, id))
    .limit(1);

  if (!existing) throw new NotFound("Notification not found");

  await db.delete(notifications).where(eq(notifications.id, id));

  return SuccessResponse(res, { message: "Notification deleted successfully" }, 200);
}

// 4. Delete notifications (specific ids if provided, or all notifications)
export async function deleteNotifications(req: Request, res: Response) {
  const db = req.db;
  const ids = (req.body as { ids?: string[] } | undefined)?.ids;

  if (Array.isArray(ids) && ids.length > 0) {
    const existing = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(inArray(notifications.id, ids));

    if (existing.length === 0) {
      return SuccessResponse(res, { message: "No matching notifications found", deletedCount: 0 }, 200);
    }

    await db.delete(notifications).where(inArray(notifications.id, ids));
    return SuccessResponse(
      res,
      {
        message: `${existing.length} notification(s) deleted successfully`,
        deletedCount: existing.length,
      },
      200
    );
  }

  await db.delete(notifications);
  return SuccessResponse(res, { message: "All notifications deleted successfully" }, 200);
}
