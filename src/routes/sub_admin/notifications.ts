import { Router } from "express";
import {
  getAllNotifications,
  markAllNotificationsRead,
  deleteNotification,
  deleteNotifications,
} from "../../controllers/sub_admin/notifications";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  getNotificationsQuerySchema,
  notificationIdParamSchema,
  deleteNotificationsSchema,
} from "../../validators/sub_admin/notifications";

const router = Router();

router.get(
  "/",
  checkPermission("notifications", "view"),
  validate(getNotificationsQuerySchema),
  catchAsync(getAllNotifications)
);
router.patch("/read-all", checkPermission("notifications", "edit"), catchAsync(markAllNotificationsRead));
router.delete(
  "/:id",
  checkPermission("notifications", "delete"),
  validate(notificationIdParamSchema),
  catchAsync(deleteNotification)
);
router.delete(
  "/",
  checkPermission("notifications", "delete"),
  validate(deleteNotificationsSchema),
  catchAsync(deleteNotifications)
);

export default router;
