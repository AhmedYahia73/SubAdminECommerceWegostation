import { Router } from "express";
import {
  getTiktokPixel,
  upsertTiktokPixel,
} from "../../controllers/sub_admin/trackingPixels";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { upsertTiktokPixelSchema } from "../../validators/sub_admin/trackingPixels";

const router = Router();

router.get("/", checkPermission("settings", "view"), catchAsync(getTiktokPixel));
router.post(
  "/",
  checkPermission("settings", "edit"),
  validate(upsertTiktokPixelSchema),
  catchAsync(upsertTiktokPixel)
);
router.put(
  "/",
  checkPermission("settings", "edit"),
  validate(upsertTiktokPixelSchema),
  catchAsync(upsertTiktokPixel)
);

export default router;
