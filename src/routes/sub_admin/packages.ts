import { Router } from "express";
import {
  getNextUpgradePackage,
  createUpgradeOrder,
} from "../../controllers/sub_admin/packages";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { uploadSingleImage } from "../../middlewares/upload";
import { createUpgradeOrderSchema } from "../../validators/sub_admin/packages";

const router = Router();

// 1. Get immediate next higher package (sort > current package sort)
router.get("/", checkPermission("packages", "view"), catchAsync(getNextUpgradePackage));

// 2. Create package upgrade order in central user_orders
router.post(
  "/order",
  checkPermission("packages", "add"),
  uploadSingleImage("receipt"),
  validate(createUpgradeOrderSchema),
  catchAsync(createUpgradeOrder)
);

export default router;
