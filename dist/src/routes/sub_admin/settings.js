"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const settings_1 = require("../../controllers/sub_admin/settings");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const upload_1 = require("../../middlewares/upload");
const settings_2 = require("../../validators/sub_admin/settings");
const router = (0, express_1.Router)();
// 1. Fetch Tenant Settings
router.get("/", (0, checkpermission_1.checkPermission)("settings", "view"), (0, catchAsync_1.catchAsync)(settings_1.getSettings));
// 2. Create (if empty) or Update (if exists) Tenant Settings (Supports POST and PUT)
router.post("/", (0, checkpermission_1.checkPermission)("settings", "edit"), (0, upload_1.uploadSingleImage)("logo"), (0, validation_1.validate)(settings_2.upsertSettingsSchema), (0, catchAsync_1.catchAsync)(settings_1.createOrUpdateSettings));
router.put("/", (0, checkpermission_1.checkPermission)("settings", "edit"), (0, upload_1.uploadSingleImage)("logo"), (0, validation_1.validate)(settings_2.upsertSettingsSchema), (0, catchAsync_1.catchAsync)(settings_1.createOrUpdateSettings));
exports.default = router;
