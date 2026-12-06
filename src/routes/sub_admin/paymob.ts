import { Router } from "express";
import { getPaymob, createOrUpdatePaymob } from "../../controllers/sub_admin/paymob";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { createUpdatePaymobSchema } from "../../validators/sub_admin/paymob";
import { uploadFieldsImages } from "../../middlewares/upload";

const router = Router();
const uploadPaymobLogos = uploadFieldsImages([
  { name: "logo", maxCount: 1 },
  { name: "wallet_logo", maxCount: 1 },
]);

// 1. View Paymob Configuration
router.get("/", checkPermission("paymob", "view"), catchAsync(getPaymob));

// 2. Create or Update Paymob Configuration (Supports POST and PUT)
router.post(
  "/",
  checkPermission("paymob", "edit"),
  uploadPaymobLogos,
  validate(createUpdatePaymobSchema),
  catchAsync(createOrUpdatePaymob)
);

router.put(
  "/",
  checkPermission("paymob", "edit"),
  uploadPaymobLogos,
  validate(createUpdatePaymobSchema),
  catchAsync(createOrUpdatePaymob)
);

export default router;
