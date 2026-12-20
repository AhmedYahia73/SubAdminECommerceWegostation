"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const pos_1 = require("../../controllers/sub_admin/pos");
const catchAsync_1 = require("../../utils/catchAsync");
const checkpermission_1 = require("../../middlewares/checkpermission");
const router = (0, express_1.Router)();
router.get("/", (0, checkpermission_1.checkPermission)(), (0, catchAsync_1.catchAsync)(pos_1.getPosStatus));
exports.default = router;
