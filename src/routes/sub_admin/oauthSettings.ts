import { Router } from "express";
import {
  getGoogleAuthSettings,
  upsertGoogleAuthSettings,
  getAppleAuthSettings,
  upsertAppleAuthSettings,
} from "../../controllers/sub_admin/oauthSettings";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  upsertGoogleAuthSettingsSchema,
  upsertAppleAuthSettingsSchema,
} from "../../validators/sub_admin/oauthSettings";

const router = Router();

// Google OAuth Settings
router.get("/google", checkPermission("settings", "view"), catchAsync(getGoogleAuthSettings));
router.post(
  "/google",
  checkPermission("settings", "edit"),
  validate(upsertGoogleAuthSettingsSchema),
  catchAsync(upsertGoogleAuthSettings)
);
router.put(
  "/google",
  checkPermission("settings", "edit"),
  validate(upsertGoogleAuthSettingsSchema),
  catchAsync(upsertGoogleAuthSettings)
);

// Apple Sign-In Settings
router.get("/apple", checkPermission("settings", "view"), catchAsync(getAppleAuthSettings));
router.post(
  "/apple",
  checkPermission("settings", "edit"),
  validate(upsertAppleAuthSettingsSchema),
  catchAsync(upsertAppleAuthSettings)
);
router.put(
  "/apple",
  checkPermission("settings", "edit"),
  validate(upsertAppleAuthSettingsSchema),
  catchAsync(upsertAppleAuthSettings)
);

export default router;
