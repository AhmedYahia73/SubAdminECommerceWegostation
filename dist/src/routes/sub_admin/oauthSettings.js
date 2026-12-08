"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const oauthSettings_1 = require("../../controllers/sub_admin/oauthSettings");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const oauthSettings_2 = require("../../validators/sub_admin/oauthSettings");
const router = (0, express_1.Router)();
// Google OAuth Settings
router.get("/google", (0, checkpermission_1.checkPermission)("settings", "view"), (0, catchAsync_1.catchAsync)(oauthSettings_1.getGoogleAuthSettings));
router.post("/google", (0, checkpermission_1.checkPermission)("settings", "edit"), (0, validation_1.validate)(oauthSettings_2.upsertGoogleAuthSettingsSchema), (0, catchAsync_1.catchAsync)(oauthSettings_1.upsertGoogleAuthSettings));
router.put("/google", (0, checkpermission_1.checkPermission)("settings", "edit"), (0, validation_1.validate)(oauthSettings_2.upsertGoogleAuthSettingsSchema), (0, catchAsync_1.catchAsync)(oauthSettings_1.upsertGoogleAuthSettings));
// Apple Sign-In Settings
router.get("/apple", (0, checkpermission_1.checkPermission)("settings", "view"), (0, catchAsync_1.catchAsync)(oauthSettings_1.getAppleAuthSettings));
router.post("/apple", (0, checkpermission_1.checkPermission)("settings", "edit"), (0, validation_1.validate)(oauthSettings_2.upsertAppleAuthSettingsSchema), (0, catchAsync_1.catchAsync)(oauthSettings_1.upsertAppleAuthSettings));
router.put("/apple", (0, checkpermission_1.checkPermission)("settings", "edit"), (0, validation_1.validate)(oauthSettings_2.upsertAppleAuthSettingsSchema), (0, catchAsync_1.catchAsync)(oauthSettings_1.upsertAppleAuthSettings));
exports.default = router;
