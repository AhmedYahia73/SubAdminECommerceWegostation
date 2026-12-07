"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const popups_1 = require("../../controllers/user/popups");
const catchAsync_1 = require("../../utils/catchAsync");
const router = (0, express_1.Router)();
router.get("/", (0, catchAsync_1.catchAsync)(popups_1.getActivePopups));
exports.default = router;
