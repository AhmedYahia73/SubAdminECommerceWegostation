import { Router } from "express";
import {
  getAllOrders,
  getApprovedOrders,
  getCanceledOrders,
  getOrderById,
  getOrderLists,
  getOrderStatusCounts,
  getPendingOrders,
  getConfirmedOrders,
  getRatedOrders,
  getReturnedOrders,
  getOutForDeliverOrders,
  getDeliveredOrders,
  updateOrderShippingStatus,
  updateOrderStatus,
} from "../../controllers/sub_admin/orders";
import { getPosOrderStats, listPosOrders } from "../../controllers/sub_admin/posOrders";
import { requirePosEnabled } from "../../middlewares/posGate";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  getOrderByIdSchema,
  getOrderListsQuerySchema,
  getOrdersByStatusQuerySchema,
  getOrdersQuerySchema,
  updateOrderShippingStatusSchema,
  updateOrderStatusSchema,
} from "../../validators/sub_admin/orders";

const router = Router();

router.get("/", checkPermission("orders", "view"), validate(getOrdersQuerySchema), catchAsync(getAllOrders));
router.get(
  "/lists",
  checkPermission("orders", ["view", "edit"]),
  validate(getOrderListsQuerySchema),
  catchAsync(getOrderLists)
);
router.get("/counts", checkPermission("orders", "view"), catchAsync(getOrderStatusCounts));
router.get(
  "/pending",
  checkPermission("orders", "view"),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getPendingOrders)
);
router.get(
  "/confirmed",
  checkPermission("orders", "view"),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getConfirmedOrders)
);
router.get(
  "/approve",
  checkPermission("orders", "view"),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getApprovedOrders)
); 
router.get(
  "/canceled",
  checkPermission("orders", "view"),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getCanceledOrders)
);
router.get(
  "/returned",
  checkPermission("orders", "view"),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getReturnedOrders)
);
router.get(
  "/out_for_deliver",
  checkPermission("orders", "view"),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getOutForDeliverOrders)
);
router.get(
  "/delivered",
  checkPermission("orders", "view"),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getDeliveredOrders)
);
router.get(
  "/rated",
  checkPermission("orders", "view"),
  validate(getOrdersQuerySchema),
  catchAsync(getRatedOrders)
);
router.get(
  "/pos",
  requirePosEnabled,
  checkPermission("orders", "view"),
  catchAsync(listPosOrders)
);
router.get(
  "/stats",
  requirePosEnabled,
  checkPermission("orders", "view"),
  catchAsync(getPosOrderStats)
);
router.get("/:id", checkPermission("orders", "view"), validate(getOrderByIdSchema), catchAsync(getOrderById));
router.patch(
  "/:id/status",
  checkPermission("orders", "edit"),
  validate(updateOrderStatusSchema),
  catchAsync(updateOrderStatus)
);
router.patch(
  "/:id/shiping-status",
  checkPermission("orders", "edit"),
  validate(updateOrderShippingStatusSchema),
  catchAsync(updateOrderShippingStatus)
);

export default router;
