import { Router } from "express";
import { getCustomerOrderById, getCustomerOrders } from "../../controllers/user/orders";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { customerAuth } from "../../middlewares/customerAuth";
import { userOrderByIdSchema, userOrdersQuerySchema } from "../../validators/user/orders";

const router = Router();

router.use(customerAuth);

router.get("/", validate(userOrdersQuerySchema), catchAsync(getCustomerOrders));
router.get("/:id", validate(userOrderByIdSchema), catchAsync(getCustomerOrderById));

export default router;
