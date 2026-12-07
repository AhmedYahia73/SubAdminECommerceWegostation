"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const bundles_1 = require("../../controllers/sub_admin/bundles");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const bundles_2 = require("../../validators/sub_admin/bundles");
const common_1 = require("../../validators/sub_admin/common");
const upload_1 = require("../../middlewares/upload");
const router = (0, express_1.Router)();
const bundleUpload = (0, upload_1.uploadFieldsImages)([
    { name: "image", maxCount: 1 },
    { name: "gallery", maxCount: 10 },
]);
router.post("/bulk-delete", (0, checkpermission_1.checkPermission)("bundles", "delete"), (0, validation_1.validate)(common_1.bulkDeleteSchema), (0, catchAsync_1.catchAsync)(bundles_1.bulkDeleteBundles));
router.delete("/bulk", (0, checkpermission_1.checkPermission)("bundles", "delete"), (0, validation_1.validate)(common_1.bulkDeleteSchema), (0, catchAsync_1.catchAsync)(bundles_1.bulkDeleteBundles));
router.get("/", (0, checkpermission_1.checkPermission)("bundles", "view"), (0, catchAsync_1.catchAsync)(bundles_1.getAllBundles));
router.get("/lists", (0, checkpermission_1.checkPermission)("bundles", ["view", "add", "edit"]), (0, catchAsync_1.catchAsync)(bundles_1.getBundleLists));
router.get("/select", (0, checkpermission_1.checkPermission)("bundles", ["view", "add", "edit"]), (0, catchAsync_1.catchAsync)(bundles_1.getBundlesSelection));
router.get("/:id", (0, checkpermission_1.checkPermission)("bundles", "view"), (0, validation_1.validate)(bundles_2.bundleIdParamSchema), (0, catchAsync_1.catchAsync)(bundles_1.getBundleById));
router.post("/", (0, checkpermission_1.checkPermission)("bundles", "add"), bundleUpload, (0, validation_1.validate)(bundles_2.createBundleSchema), (0, catchAsync_1.catchAsync)(bundles_1.createBundle));
router.put("/:id", (0, checkpermission_1.checkPermission)("bundles", "edit"), bundleUpload, (0, validation_1.validate)(bundles_2.updateBundleSchema), (0, catchAsync_1.catchAsync)(bundles_1.updateBundle));
router.delete("/:id", (0, checkpermission_1.checkPermission)("bundles", "delete"), (0, validation_1.validate)(bundles_2.bundleIdParamSchema), (0, catchAsync_1.catchAsync)(bundles_1.deleteBundle));
exports.default = router;
