import { Router } from "express";
import { getFawry, createOrUpdateFawry } from "../../controllers/sub_admin/fawry";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { createUpdateFawrySchema } from "../../validators/sub_admin/fawry";
import { uploadSingleImage } from "../../middlewares/upload";

const router = Router();

// 1. View Fawry Configuration
router.get("/", checkPermission("fawry", "view"), catchAsync(getFawry));

// 2. Create or Update Fawry Configuration (Supports POST and PUT)
router.post(
  "/",
  checkPermission("fawry", "edit"),
  uploadSingleImage("logo"),
  validate(createUpdateFawrySchema),
  catchAsync(createOrUpdateFawry)
);

router.put(
  "/",
  checkPermission("fawry", "edit"),
  uploadSingleImage("logo"),
  validate(createUpdateFawrySchema),
  catchAsync(createOrUpdateFawry)
);

export default router;
