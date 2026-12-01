"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const themes_1 = require("../../controllers/user/themes");
const catchAsync_1 = require("../../utils/catchAsync");
const router = (0, express_1.Router)();
router.get("/", (0, catchAsync_1.catchAsync)(themes_1.getUserTheme));
exports.default = router;
