"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const metaAds_1 = require("../../controllers/sub_admin/metaAds");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const metaAds_2 = require("../../validators/sub_admin/metaAds");
const router = (0, express_1.Router)();
// 1. Fetch Meta Ads Configuration
router.get("/", (0, checkpermission_1.checkPermission)("settings", "view"), (0, catchAsync_1.catchAsync)(metaAds_1.getMetaAds));
// 2. Upsert Meta Ads Configuration
router.put("/", (0, checkpermission_1.checkPermission)("settings", "edit"), (0, validation_1.validate)(metaAds_2.upsertMetaAdsSchema), (0, catchAsync_1.catchAsync)(metaAds_1.upsertMetaAds));
// 3. Fetch Live Meta Ads Insights & Conversion Rate
router.get("/insights", (0, checkpermission_1.checkPermission)("settings", "view"), (0, validation_1.validate)(metaAds_2.getMetaAdsInsightsSchema), (0, catchAsync_1.catchAsync)(metaAds_1.getMetaAdsInsights));
exports.default = router;
