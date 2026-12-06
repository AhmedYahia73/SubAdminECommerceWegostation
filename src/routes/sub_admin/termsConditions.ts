import { Router } from "express";
import {
  getTermsConditions,
  createOrUpdateTermsConditions,
} from "../../controllers/sub_admin/termsConditions";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import { upsertTermsConditionsSchema } from "../../validators/sub_admin/termsConditions";

const router = Router();

// 1. Fetch Terms & Conditions
router.get("/", checkPermission("terms_conditions", "view"), catchAsync(getTermsConditions));

// 2. Create (if empty) or Update (if exists) Terms & Conditions (Supports POST and PUT)
router.post(
  "/",
  checkPermission("terms_conditions", "edit"),
  validate(upsertTermsConditionsSchema),
  catchAsync(createOrUpdateTermsConditions)
);

router.put(
  "/",
  checkPermission("terms_conditions", "edit"),
  validate(upsertTermsConditionsSchema),
  catchAsync(createOrUpdateTermsConditions)
);

export default router;
