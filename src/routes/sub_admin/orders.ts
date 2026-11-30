import { Router } from "express";
import {
  getAllOrders,
  getOrderById,
  updateOrderStatus,
} from "../../controllers/sub_admin/orders";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  getOrdersQuerySchema,
  getOrderByIdSchema,
  updateOrderStatusSchema,
} from "../../validators/sub_admin/orders";

const router = Router();

router.get("/", checkOnlyAdmin(), validate(getOrdersQuerySchema), catchAsync(getAllOrders));
router.get("/:id", checkOnlyAdmin(), validate(getOrderByIdSchema), catchAsync(getOrderById));
router.patch(
  "/:id/status",
  checkOnlyAdmin(),
  validate(updateOrderStatusSchema),
  catchAsync(updateOrderStatus)
);

export default router;
