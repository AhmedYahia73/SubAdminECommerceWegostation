"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const cash_1 = require("../../controllers/cash");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const upload_1 = require("../../middlewares/upload");
const cash_2 = require("../../validators/cash");
const router = (0, express_1.Router)();
// Get cash settings
router.get("/", (0, checkpermission_1.checkPermission)("cash", "view"), (0, catchAsync_1.catchAsync)(cash_1.getCash));
// Create cash settings (only if not exists)
router.post("/", (0, checkpermission_1.checkPermission)("cash", "edit"), (0, upload_1.uploadSingleImage)("logo"), (0, validation_1.validate)(cash_2.createCashSchema), (0, catchAsync_1.catchAsync)(cash_1.createCash));
// Update cash settings (create if not exists)
router.put("/", (0, checkpermission_1.checkPermission)("cash", "edit"), (0, upload_1.uploadSingleImage)("logo"), (0, validation_1.validate)(cash_2.updateCashSchema), (0, catchAsync_1.catchAsync)(cash_1.updateCash));
exports.default = router;
