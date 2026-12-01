import { Router } from "express";
import { getSettings, createOrUpdateSettings } from "../../controllers/sub_admin/settings";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { uploadSingleImage } from "../../middlewares/upload";
import { upsertSettingsSchema } from "../../validators/sub_admin/settings";

const router = Router();

// 1. Fetch Tenant Settings
router.get("/", checkOnlyAdmin(), catchAsync(getSettings));

// 2. Create (if empty) or Update (if exists) Tenant Settings (Supports POST and PUT)
router.post(
  "/",
  checkOnlyAdmin(),
  uploadSingleImage("logo"),
  validate(upsertSettingsSchema),
  catchAsync(createOrUpdateSettings)
);

router.put(
  "/",
  checkOnlyAdmin(),
  uploadSingleImage("logo"),
  validate(upsertSettingsSchema),
  catchAsync(createOrUpdateSettings)
);

export default router;
