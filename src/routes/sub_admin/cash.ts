import { Router } from "express";
import { getCash, createCash, updateCash } from "../../controllers/cash";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { uploadSingleImage } from "../../middlewares/upload";
import { createCashSchema, updateCashSchema } from "../../validators/cash";

const router = Router();

// Get cash settings
router.get("/", checkPermission("cash", "view"), catchAsync(getCash));

// Create cash settings (only if not exists)
router.post(
  "/",
  checkPermission("cash", "edit"),
  uploadSingleImage("logo"),
  validate(createCashSchema),
  catchAsync(createCash)
);

// Update cash settings (create if not exists)
router.put(
  "/",
  checkPermission("cash", "edit"),
  uploadSingleImage("logo"),
  validate(updateCashSchema),
  catchAsync(updateCash)
);

export default router;
