"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const lookups_1 = require("../../controllers/user/lookups");
const catchAsync_1 = require("../../utils/catchAsync");
const router = (0, express_1.Router)();
router.get("/oauth", (0, catchAsync_1.catchAsync)(lookups_1.getUserOAuthSettings));
exports.default = router;
