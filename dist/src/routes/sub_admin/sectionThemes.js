"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const sectionThemes_1 = require("../../controllers/sub_admin/sectionThemes");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const sectionThemes_2 = require("../../validators/sub_admin/sectionThemes");
const router = (0, express_1.Router)();
// 1. Fetch active central section_themes by central section_id with tenant activation `status`
router.get("/", (0, checkpermission_1.checkPermission)("sections", "view"), (0, validation_1.validate)(sectionThemes_2.getSectionThemesBySectionSchema), (0, catchAsync_1.catchAsync)(sectionThemes_1.getSectionThemesByCentralSection));
// 2. Activate (create or update) tenant section_theme from central section_theme_id
router.post("/activate", (0, checkpermission_1.checkPermission)("sections", "edit"), (0, validation_1.validate)(sectionThemes_2.activateSectionThemeSchema), (0, catchAsync_1.catchAsync)(sectionThemes_1.activateSectionTheme));
// 3. Edit tenant section_theme `data` JSON array by section_name & section_theme_name
router.put("/data", (0, checkpermission_1.checkPermission)("sections", "edit"), (0, validation_1.validate)(sectionThemes_2.updateSectionThemeDataSchema), (0, catchAsync_1.catchAsync)(sectionThemes_1.updateSectionThemeData));
// 4. Delete tenant section_theme by ID
router.delete("/:id", (0, checkpermission_1.checkPermission)("sections", "delete"), (0, validation_1.validate)(sectionThemes_2.sectionThemeIdParamSchema), (0, catchAsync_1.catchAsync)(sectionThemes_1.deleteSectionTheme));
exports.default = router;
