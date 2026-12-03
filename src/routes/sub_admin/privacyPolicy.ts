import { Router } from "express";
import {
  getPrivacyPolicy,
  createOrUpdatePrivacyPolicy,
} from "../../controllers/sub_admin/privacyPolicy";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import { upsertPrivacyPolicySchema } from "../../validators/sub_admin/privacyPolicy";

const router = Router();

// 1. Fetch Privacy Policy
router.get("/", checkOnlyAdmin(), catchAsync(getPrivacyPolicy));

// 2. Create (if empty) or Update (if exists) Privacy Policy (Supports POST and PUT)
router.post(
  "/",
  checkOnlyAdmin(),
  validate(upsertPrivacyPolicySchema),
  catchAsync(createOrUpdatePrivacyPolicy)
);

router.put(
  "/",
  checkOnlyAdmin(),
  validate(upsertPrivacyPolicySchema),
  catchAsync(createOrUpdatePrivacyPolicy)
);

export default router;
