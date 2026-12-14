import { Router } from "express";
import {
  getMetaAds,
  upsertMetaAds,
  getMetaAdsInsights,
} from "../../controllers/sub_admin/metaAds";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  upsertMetaAdsSchema,
  getMetaAdsInsightsSchema,
} from "../../validators/sub_admin/metaAds";

const router = Router();

// 1. Fetch Meta Ads Configuration
router.get("/", checkPermission("settings", "view"), catchAsync(getMetaAds));

// 2. Upsert Meta Ads Configuration
router.put(
  "/",
  checkPermission("settings", "edit"),
  validate(upsertMetaAdsSchema),
  catchAsync(upsertMetaAds)
);

// 3. Fetch Live Meta Ads Insights & Conversion Rate
router.get(
  "/insights",
  checkPermission("settings", "view"),
  validate(getMetaAdsInsightsSchema),
  catchAsync(getMetaAdsInsights)
);

export default router;
