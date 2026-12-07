"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const packages_1 = require("../../controllers/sub_admin/packages");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const upload_1 = require("../../middlewares/upload");
const packages_2 = require("../../validators/sub_admin/packages");
const router = (0, express_1.Router)();
// 1. Get immediate next higher package (sort > current package sort)
router.get("/", (0, checkpermission_1.checkPermission)("packages", "view"), (0, catchAsync_1.catchAsync)(packages_1.getNextUpgradePackage));
// 2. Create package upgrade order in central user_orders
router.post("/order", (0, checkpermission_1.checkPermission)("packages", "add"), (0, upload_1.uploadSingleImage)("receipt"), (0, validation_1.validate)(packages_2.createUpgradeOrderSchema), (0, catchAsync_1.catchAsync)(packages_1.createUpgradeOrder));
exports.default = router;
