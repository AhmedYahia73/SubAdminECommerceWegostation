import { Request, Response } from "express";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { notifications } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";
import { extractLang } from "../../utils/localization";
import { getLiveInventoryAlerts } from "../../services/pos/inventoryAlertService";

// 1. Fetch Notifications (Paginated, newest first, optional ?type=low_stock|expiry_warning|expired|order|general)
export async function getAllNotifications(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getPaginationParams(req);
  const typeFilter = typeof req.query.type === "string" ? req.query.type.trim() : "";

  const whereClause = typeFilter ? eq(notifications.type, typeFilter) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(notifications)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const [unreadResult] = await db
    .select({ unread: sql<number>`count(*)` })
    .from(notifications)
    .where(eq(notifications.is_read, false));
  const unreadCount = Number(unreadResult?.unread || 0);

  const list = await db
    .select()
    .from(notifications)
    .where(whereClause)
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

// 1.5 Live Inventory Alerts (low stock + near-expiry / expired batches per branch/warehouse)
export async function getInventoryAlerts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const data = await getLiveInventoryAlerts(db, lang);
  return SuccessResponse(res, data, 200);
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
