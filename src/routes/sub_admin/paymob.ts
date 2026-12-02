import { Router } from "express";
import { getPaymob, createOrUpdatePaymob } from "../../controllers/sub_admin/paymob";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { createUpdatePaymobSchema } from "../../validators/sub_admin/paymob";
import { uploadFieldsImages } from "../../middlewares/upload";

const router = Router();
const uploadPaymobLogos = uploadFieldsImages([
  { name: "logo", maxCount: 1 },
  { name: "wallet_logo", maxCount: 1 },
]);

// 1. View Paymob Configuration
router.get("/", checkOnlyAdmin(), catchAsync(getPaymob));

// 2. Create or Update Paymob Configuration (Supports POST and PUT)
router.post(
  "/",
  checkOnlyAdmin(),
  uploadPaymobLogos,
  validate(createUpdatePaymobSchema),
  catchAsync(createOrUpdatePaymob)
);

router.put(
  "/",
  checkOnlyAdmin(),
  uploadPaymobLogos,
  validate(createUpdatePaymobSchema),
  catchAsync(createOrUpdatePaymob)
);

export default router;
