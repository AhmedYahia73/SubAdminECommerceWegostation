"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const themes_1 = require("../../controllers/sub_admin/themes");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const themes_2 = require("../../validators/sub_admin/themes");
const router = (0, express_1.Router)();
// 1. Fetch active themes from Central Schema
router.get("/central", (0, checkpermission_1.checkPermission)("themes", "view"), (0, catchAsync_1.catchAsync)(themes_1.getCentralThemes));
// 2. Fetch tenant's selected theme
router.get("/", (0, checkpermission_1.checkPermission)("themes", "view"), (0, catchAsync_1.catchAsync)(themes_1.getTheme));
// 3. Create or Update tenant's theme (Supports POST and PUT)
router.post("/", (0, checkpermission_1.checkPermission)("themes", "edit"), (0, validation_1.validate)(themes_2.upsertThemeSchema), (0, catchAsync_1.catchAsync)(themes_1.upsertTheme));
router.put("/", (0, checkpermission_1.checkPermission)("themes", "edit"), (0, validation_1.validate)(themes_2.upsertThemeSchema), (0, catchAsync_1.catchAsync)(themes_1.upsertTheme));
exports.default = router;
