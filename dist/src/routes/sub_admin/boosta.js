"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const boosta_1 = require("../../controllers/sub_admin/boosta");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const checkpermission_1 = require("../../middlewares/checkpermission");
const boosta_2 = require("../../validators/sub_admin/boosta");
const router = (0, express_1.Router)();
// 1. View Boosta Configuration
router.get("/", (0, checkpermission_1.checkPermission)("boosta", "view"), (0, catchAsync_1.catchAsync)(boosta_1.getBoosta));
// 2. Create or Update Boosta Configuration (Supports POST and PUT)
router.post("/", (0, checkpermission_1.checkPermission)("boosta", "edit"), (0, validation_1.validate)(boosta_2.createUpdateBoostaSchema), (0, catchAsync_1.catchAsync)(boosta_1.createOrUpdateBoosta));
router.put("/", (0, checkpermission_1.checkPermission)("boosta", "edit"), (0, validation_1.validate)(boosta_2.createUpdateBoostaSchema), (0, catchAsync_1.catchAsync)(boosta_1.createOrUpdateBoosta));
exports.default = router;
