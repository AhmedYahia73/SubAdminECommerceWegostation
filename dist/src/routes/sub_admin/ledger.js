"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const ledger_1 = require("../../controllers/sub_admin/ledger");
const catchAsync_1 = require("../../utils/catchAsync");
const checkpermission_1 = require("../../middlewares/checkpermission");
const router = (0, express_1.Router)();
router.get("/", (0, checkpermission_1.checkPermission)("ledger", "view"), (0, catchAsync_1.catchAsync)(ledger_1.listLedger));
exports.default = router;
