import { Router } from "express";
import {
  getCustomerOrderById,
  getCustomerOrders,
  rateCustomerOrder,
} from "../../controllers/user/orders";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { customerAuth } from "../../middlewares/customerAuth";
import {
  rateCustomerOrderSchema,
  userOrderByIdSchema,
  userOrdersQuerySchema,
} from "../../validators/user/orders";

const router = Router();

router.use(customerAuth);

router.get("/", validate(userOrdersQuerySchema), catchAsync(getCustomerOrders));
router.post("/rate", validate(rateCustomerOrderSchema), catchAsync(rateCustomerOrder));
router.get("/:id", validate(userOrderByIdSchema), catchAsync(getCustomerOrderById));

export default router;
