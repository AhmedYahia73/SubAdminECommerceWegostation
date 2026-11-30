import { Router } from "express";
import { getUserBrands } from "../../controllers/user/brands";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { userPaginationQuerySchema } from "../../validators/user/products";

const router = Router();

router.get("/", validate(userPaginationQuerySchema), catchAsync(getUserBrands));

export default router;
