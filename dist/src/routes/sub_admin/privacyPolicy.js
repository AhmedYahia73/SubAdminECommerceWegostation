"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const privacyPolicy_1 = require("../../controllers/sub_admin/privacyPolicy");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const privacyPolicy_2 = require("../../validators/sub_admin/privacyPolicy");
const router = (0, express_1.Router)();
// 1. Fetch Privacy Policy
router.get("/", (0, checkpermission_1.checkPermission)("privacy_policy", "view"), (0, catchAsync_1.catchAsync)(privacyPolicy_1.getPrivacyPolicy));
// 2. Create (if empty) or Update (if exists) Privacy Policy (Supports POST and PUT)
router.post("/", (0, checkpermission_1.checkPermission)("privacy_policy", "edit"), (0, validation_1.validate)(privacyPolicy_2.upsertPrivacyPolicySchema), (0, catchAsync_1.catchAsync)(privacyPolicy_1.createOrUpdatePrivacyPolicy));
router.put("/", (0, checkpermission_1.checkPermission)("privacy_policy", "edit"), (0, validation_1.validate)(privacyPolicy_2.upsertPrivacyPolicySchema), (0, catchAsync_1.catchAsync)(privacyPolicy_1.createOrUpdatePrivacyPolicy));
exports.default = router;
