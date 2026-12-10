import { Router } from "express";
import {
  getFacebookPixel,
  upsertFacebookPixel,
} from "../../controllers/sub_admin/trackingPixels";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { upsertFacebookPixelSchema } from "../../validators/sub_admin/trackingPixels";

const router = Router();

router.get("/", checkPermission("settings", "view"), catchAsync(getFacebookPixel));
router.post(
  "/",
  checkPermission("settings", "edit"),
  validate(upsertFacebookPixelSchema),
  catchAsync(upsertFacebookPixel)
);
router.put(
  "/",
  checkPermission("settings", "edit"),
  validate(upsertFacebookPixelSchema),
  catchAsync(upsertFacebookPixel)
);

export default router;
