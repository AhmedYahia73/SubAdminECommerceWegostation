"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const sub_categories_1 = require("../../controllers/sub_admin/sub_categories");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const sub_categories_2 = require("../../validators/sub_admin/sub_categories");
const common_1 = require("../../validators/sub_admin/common");
const upload_1 = require("../../middlewares/upload");
const router = (0, express_1.Router)();
// Bulk delete operations (MUST precede /:id)
router.post("/bulk-delete", (0, checkpermission_1.checkPermission)("categories", "delete"), (0, validation_1.validate)(common_1.bulkDeleteSchema), (0, catchAsync_1.catchAsync)(sub_categories_1.bulkDeleteSubCategories));
router.delete("/bulk", (0, checkpermission_1.checkPermission)("categories", "delete"), (0, validation_1.validate)(common_1.bulkDeleteSchema), (0, catchAsync_1.catchAsync)(sub_categories_1.bulkDeleteSubCategories));
// Query operations
router.get("/", (0, checkpermission_1.checkPermission)("categories", "view"), (0, catchAsync_1.catchAsync)(sub_categories_1.getAllSubCategories));
router.get("/select", (0, checkpermission_1.checkPermission)("categories", ["view", "add", "edit"]), (0, catchAsync_1.catchAsync)(sub_categories_1.getSubCategoriesSelection));
// CRUD operations
router.get("/:id", (0, checkpermission_1.checkPermission)("categories", "view"), (0, validation_1.validate)(sub_categories_2.subCategoryIdParamSchema), (0, catchAsync_1.catchAsync)(sub_categories_1.getSubCategoryById));
router.post("/", (0, checkpermission_1.checkPermission)("categories", "add"), (0, upload_1.uploadFieldsImages)([{ name: "banner", maxCount: 1 }, { name: "cover_image", maxCount: 1 }]), (0, validation_1.validate)(sub_categories_2.createSubCategorySchema), (0, catchAsync_1.catchAsync)(sub_categories_1.createSubCategory));
router.put("/:id", (0, checkpermission_1.checkPermission)("categories", "edit"), (0, upload_1.uploadFieldsImages)([{ name: "banner", maxCount: 1 }, { name: "cover_image", maxCount: 1 }]), (0, validation_1.validate)(sub_categories_2.updateSubCategorySchema), (0, catchAsync_1.catchAsync)(sub_categories_1.updateSubCategory));
router.delete("/:id", (0, checkpermission_1.checkPermission)("categories", "delete"), (0, validation_1.validate)(sub_categories_2.subCategoryIdParamSchema), (0, catchAsync_1.catchAsync)(sub_categories_1.deleteSubCategory));
exports.default = router;
