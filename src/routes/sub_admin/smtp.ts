import { Router } from "express";
import {
  getSmtpSettings,
  upsertSmtpSettings,
  testSmtpSettings,
} from "../../controllers/sub_admin/smtp";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { upsertSmtpSchema, testSmtpSchema } from "../../validators/sub_admin/smtp";

const router = Router();

router.get("/", checkPermission("settings", "view"), catchAsync(getSmtpSettings));
router.post(
  "/",
  checkPermission("settings", "edit"),
  validate(upsertSmtpSchema),
  catchAsync(upsertSmtpSettings)
);
router.put(
  "/",
  checkPermission("settings", "edit"),
  validate(upsertSmtpSchema),
  catchAsync(upsertSmtpSettings)
);
router.post(
  "/test",
  checkPermission("settings", "edit"),
  validate(testSmtpSchema),
  catchAsync(testSmtpSettings)
);

export default router;
