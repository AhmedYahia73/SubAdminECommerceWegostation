"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const termsConditions_1 = require("../../controllers/sub_admin/termsConditions");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const termsConditions_2 = require("../../validators/sub_admin/termsConditions");
const router = (0, express_1.Router)();
// 1. Fetch Terms & Conditions
router.get("/", (0, checkpermission_1.checkPermission)("terms_conditions", "view"), (0, catchAsync_1.catchAsync)(termsConditions_1.getTermsConditions));
// 2. Create (if empty) or Update (if exists) Terms & Conditions (Supports POST and PUT)
router.post("/", (0, checkpermission_1.checkPermission)("terms_conditions", "edit"), (0, validation_1.validate)(termsConditions_2.upsertTermsConditionsSchema), (0, catchAsync_1.catchAsync)(termsConditions_1.createOrUpdateTermsConditions));
router.put("/", (0, checkpermission_1.checkPermission)("terms_conditions", "edit"), (0, validation_1.validate)(termsConditions_2.upsertTermsConditionsSchema), (0, catchAsync_1.catchAsync)(termsConditions_1.createOrUpdateTermsConditions));
exports.default = router;
