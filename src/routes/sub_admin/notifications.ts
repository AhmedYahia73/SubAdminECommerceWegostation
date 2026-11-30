import { Router } from "express";
import {
  getAllNotifications,
  markAllNotificationsRead,
  deleteNotification,
  deleteNotifications,
} from "../../controllers/sub_admin/notifications";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  getNotificationsQuerySchema,
  notificationIdParamSchema,
  deleteNotificationsSchema,
} from "../../validators/sub_admin/notifications";

const router = Router();

router.get(
  "/",
  checkOnlyAdmin(),
  validate(getNotificationsQuerySchema),
  catchAsync(getAllNotifications)
);
router.patch("/read-all", checkOnlyAdmin(), catchAsync(markAllNotificationsRead));
router.delete(
  "/:id",
  checkOnlyAdmin(),
  validate(notificationIdParamSchema),
  catchAsync(deleteNotification)
);
router.delete(
  "/",
  checkOnlyAdmin(),
  validate(deleteNotificationsSchema),
  catchAsync(deleteNotifications)
);

export default router;
