import { Router } from "express";
import {
  getGoogleAnalytics,
  upsertGoogleAnalytics,
} from "../../controllers/sub_admin/trackingPixels";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { upsertGoogleAnalyticsSchema } from "../../validators/sub_admin/trackingPixels";

const router = Router();

router.get("/", checkPermission("settings", "view"), catchAsync(getGoogleAnalytics));
router.post(
  "/",
  checkPermission("settings", "edit"),
  validate(upsertGoogleAnalyticsSchema),
  catchAsync(upsertGoogleAnalytics)
);
router.put(
  "/",
  checkPermission("settings", "edit"),
  validate(upsertGoogleAnalyticsSchema),
  catchAsync(upsertGoogleAnalytics)
);

export default router;
