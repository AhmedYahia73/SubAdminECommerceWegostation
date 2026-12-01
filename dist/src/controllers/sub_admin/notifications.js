"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllNotifications = getAllNotifications;
exports.markAllNotificationsRead = markAllNotificationsRead;
exports.deleteNotification = deleteNotification;
exports.deleteNotifications = deleteNotifications;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const pagination_1 = require("../../utils/pagination");
// 1. Fetch Notifications (Paginated, newest first)
async function getAllNotifications(req, res) {
    const db = req.db;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const [countResult] = await db.select({ total: (0, drizzle_orm_1.sql) `count(*)` }).from(schema_1.notifications);
    const total = Number(countResult?.total || 0);
    const [unreadResult] = await db
        .select({ unread: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.notifications)
        .where((0, drizzle_orm_1.eq)(schema_1.notifications.is_read, false));
    const unreadCount = Number(unreadResult?.unread || 0);
    const list = await db
        .select()
        .from(schema_1.notifications)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.notifications.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, {
        notifications: list,
        unread_count: unreadCount,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 2. Mark all notifications as read (is_read = true)
async function markAllNotificationsRead(req, res) {
    const db = req.db;
    await db
        .update(schema_1.notifications)
        .set({ is_read: true })
        .where((0, drizzle_orm_1.eq)(schema_1.notifications.is_read, false));
    return (0, response_1.SuccessResponse)(res, { message: "All notifications marked as read" }, 200);
}
// 3. Delete single notification by ID
async function deleteNotification(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db
        .select({ id: schema_1.notifications.id })
        .from(schema_1.notifications)
        .where((0, drizzle_orm_1.eq)(schema_1.notifications.id, id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Notification not found");
    await db.delete(schema_1.notifications).where((0, drizzle_orm_1.eq)(schema_1.notifications.id, id));
    return (0, response_1.SuccessResponse)(res, { message: "Notification deleted successfully" }, 200);
}
// 4. Delete notifications (specific ids if provided, or all notifications)
async function deleteNotifications(req, res) {
    const db = req.db;
    const ids = req.body?.ids;
    if (Array.isArray(ids) && ids.length > 0) {
        const existing = await db
            .select({ id: schema_1.notifications.id })
            .from(schema_1.notifications)
            .where((0, drizzle_orm_1.inArray)(schema_1.notifications.id, ids));
        if (existing.length === 0) {
            return (0, response_1.SuccessResponse)(res, { message: "No matching notifications found", deletedCount: 0 }, 200);
        }
        await db.delete(schema_1.notifications).where((0, drizzle_orm_1.inArray)(schema_1.notifications.id, ids));
        return (0, response_1.SuccessResponse)(res, {
            message: `${existing.length} notification(s) deleted successfully`,
            deletedCount: existing.length,
        }, 200);
    }
    await db.delete(schema_1.notifications);
    return (0, response_1.SuccessResponse)(res, { message: "All notifications deleted successfully" }, 200);
}
