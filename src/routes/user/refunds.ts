import { Router } from "express";
import {
  createUserRefund,
  getUserRefundById,
  getUserRefunds,
} from "../../controllers/user/refunds";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { customerAuth } from "../../middlewares/customerAuth";
import { optionalAuth } from "../../middlewares/optionalAuth";
import {
  createUserRefundSchema,
  getUserRefundByIdSchema,
  getUserRefundsQuerySchema,
} from "../../validators/user/refunds";

const router = Router();

router.post(
  "/",
  optionalAuth,
  validate(createUserRefundSchema),
  catchAsync(createUserRefund)
);

router.use(customerAuth);

router.get(
  "/",
  validate(getUserRefundsQuerySchema),
  catchAsync(getUserRefunds)
);
router.get(
  "/:id",
  validate(getUserRefundByIdSchema),
  catchAsync(getUserRefundById)
);

export default router;
