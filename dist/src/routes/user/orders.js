"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const orders_1 = require("../../controllers/user/orders");
const catchAsync_1 = require("../../utils/catchAsync");
const validation_1 = require("../../middlewares/validation");
const customerAuth_1 = require("../../middlewares/customerAuth");
const optionalAuth_1 = require("../../middlewares/optionalAuth");
const upload_1 = require("../../middlewares/upload");
const orders_2 = require("../../validators/user/orders");
const router = (0, express_1.Router)();
// Public order tracking (optional auth: unauthenticated requests require exact full order_number)
router.get("/track/:order_number", optionalAuth_1.optionalAuth, (0, validation_1.validate)(orders_2.trackOrderSchema), (0, catchAsync_1.catchAsync)(orders_1.trackOrder));
router.use(customerAuth_1.customerAuth);
router.get("/", (0, validation_1.validate)(orders_2.userOrdersQuerySchema), (0, catchAsync_1.catchAsync)(orders_1.getCustomerOrders));
router.post("/rate", (0, validation_1.validate)(orders_2.rateCustomerOrderSchema), (0, catchAsync_1.catchAsync)(orders_1.rateCustomerOrder));
router.get("/:id", (0, validation_1.validate)(orders_2.userOrderByIdSchema), (0, catchAsync_1.catchAsync)(orders_1.getCustomerOrderById));
router.put("/:id", (0, upload_1.uploadSingleImage)("receipt"), (0, validation_1.validate)(orders_2.updateCustomerOrderSchema), (0, catchAsync_1.catchAsync)(orders_1.updateCustomerOrder));
exports.default = router;
