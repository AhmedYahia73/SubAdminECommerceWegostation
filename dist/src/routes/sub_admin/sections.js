"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const sections_1 = require("../../controllers/sub_admin/sections");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const upload_1 = require("../../middlewares/upload");
const sections_2 = require("../../validators/sub_admin/sections");
const router = (0, express_1.Router)();
// 1. Fetch sections (Paginated)
router.get("/", (0, checkpermission_1.checkPermission)("sections", "view"), (0, catchAsync_1.catchAsync)(sections_1.getAllSections));
router.get("/:identifier", (0, checkpermission_1.checkPermission)("sections", "view"), (0, validation_1.validate)(sections_2.sectionIdentifierParamSchema), (0, catchAsync_1.catchAsync)(sections_1.getSectionByIdentifier));
// 2. Create or Update section by name (Supports POST and PUT, JSON or multipart/form-data with image_<index>)
router.post("/", (0, checkpermission_1.checkPermission)("sections", "edit"), upload_1.uploadAnyImages, (0, validation_1.validate)(sections_2.upsertSectionSchema), (0, catchAsync_1.catchAsync)(sections_1.upsertSection));
router.put("/", (0, checkpermission_1.checkPermission)("sections", "edit"), upload_1.uploadAnyImages, (0, validation_1.validate)(sections_2.upsertSectionSchema), (0, catchAsync_1.catchAsync)(sections_1.upsertSection));
exports.default = router;
