import { Router } from "express";
import {
  getCustomerOrderById,
  getCustomerOrders,
  rateCustomerOrder,
  trackOrder,
  updateCustomerOrder,
} from "../../controllers/user/orders";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { customerAuth } from "../../middlewares/customerAuth";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { uploadSingleImage } from "../../middlewares/upload";
import {
  rateCustomerOrderSchema,
  trackOrderSchema,
  updateCustomerOrderSchema,
  userOrderByIdSchema,
  userOrdersQuerySchema,
} from "../../validators/user/orders";

const router = Router();

// Public order tracking (optional auth: unauthenticated requests require exact full order_number)
router.get("/track/:order_number", optionalAuth, validate(trackOrderSchema), catchAsync(trackOrder));

router.use(customerAuth);

router.get("/", validate(userOrdersQuerySchema), catchAsync(getCustomerOrders));
router.post("/rate", validate(rateCustomerOrderSchema), catchAsync(rateCustomerOrder));
router.get("/:id", validate(userOrderByIdSchema), catchAsync(getCustomerOrderById));
router.put(
  "/:id",
  uploadSingleImage("receipt"),
  validate(updateCustomerOrderSchema),
  catchAsync(updateCustomerOrder)
);

export default router;
