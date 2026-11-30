import { Router } from "express";
import { getUserCategories } from "../../controllers/user/categories";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { userPaginationQuerySchema } from "../../validators/user/products";

const router = Router();

router.get("/", validate(userPaginationQuerySchema), catchAsync(getUserCategories));

export default router;
