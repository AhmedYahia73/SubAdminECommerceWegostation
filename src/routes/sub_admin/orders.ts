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
  getRejectedOrders,
  getReturnedOrders,
  getOutForDeliverOrders,
  getDeliveredOrders,
  updateOrderShippingStatus,
  updateOrderStatus,
} from "../../controllers/sub_admin/orders";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  getOrderByIdSchema,
  getOrderListsQuerySchema,
  getOrdersByStatusQuerySchema,
  getOrdersQuerySchema,
  updateOrderShippingStatusSchema,
  updateOrderStatusSchema,
} from "../../validators/sub_admin/orders";

const router = Router();

router.get("/", checkOnlyAdmin(), validate(getOrdersQuerySchema), catchAsync(getAllOrders));
router.get(
  "/lists",
  checkOnlyAdmin(),
  validate(getOrderListsQuerySchema),
  catchAsync(getOrderLists)
);
router.get("/counts", checkOnlyAdmin(), catchAsync(getOrderStatusCounts));
router.get(
  "/pending",
  checkOnlyAdmin(),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getPendingOrders)
);
router.get(
  "/confirmed",
  checkOnlyAdmin(),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getConfirmedOrders)
);
router.get(
  "/approve",
  checkOnlyAdmin(),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getApprovedOrders)
);
router.get(
  "/reject",
  checkOnlyAdmin(),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getRejectedOrders)
);
router.get(
  "/canceled",
  checkOnlyAdmin(),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getCanceledOrders)
);
router.get(
  "/returned",
  checkOnlyAdmin(),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getReturnedOrders)
);
router.get(
  "/out_for_deliver",
  checkOnlyAdmin(),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getOutForDeliverOrders)
);
router.get(
  "/delivered",
  checkOnlyAdmin(),
  validate(getOrdersByStatusQuerySchema),
  catchAsync(getDeliveredOrders)
);
router.get(
  "/rated",
  checkOnlyAdmin(),
  validate(getOrdersQuerySchema),
  catchAsync(getRatedOrders)
);
router.get("/:id", checkOnlyAdmin(), validate(getOrderByIdSchema), catchAsync(getOrderById));
router.patch(
  "/:id/status",
  checkOnlyAdmin(),
  validate(updateOrderStatusSchema),
  catchAsync(updateOrderStatus)
);
router.patch(
  "/:id/shiping-status",
  checkOnlyAdmin(),
  validate(updateOrderShippingStatusSchema),
  catchAsync(updateOrderShippingStatus)
);

export default router;
