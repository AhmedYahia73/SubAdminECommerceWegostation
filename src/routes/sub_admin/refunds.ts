import { Router } from "express";
import {
  getAllRefunds,
  getRefundById,
  getRefundLists,
  getRefundStatusCounts,
  updateRefundStatus,
} from "../../controllers/sub_admin/refunds";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  getRefundByIdSchema,
  getRefundsQuerySchema,
  updateRefundStatusSchema,
} from "../../validators/sub_admin/refunds";

const router = Router();

router.get(
  "/",
  checkPermission("refunds", "view"),
  validate(getRefundsQuerySchema),
  catchAsync(getAllRefunds)
);
router.get(
  "/lists",
  checkPermission("refunds", ["view", "edit"]),
  catchAsync(getRefundLists)
);
router.get(
  "/counts",
  checkPermission("refunds", "view"),
  catchAsync(getRefundStatusCounts)
);
router.get(
  "/:id",
  checkPermission("refunds", "view"),
  validate(getRefundByIdSchema),
  catchAsync(getRefundById)
);
router.patch(
  "/:id/status",
  checkPermission("refunds", "edit"),
  validate(updateRefundStatusSchema),
  catchAsync(updateRefundStatus)
);

export default router;
