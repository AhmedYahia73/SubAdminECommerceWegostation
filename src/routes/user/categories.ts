import { Router } from "express";
import {
  getUserCategories,
  getUserFeaturedCategories,
} from "../../controllers/user/categories";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { userPaginationQuerySchema } from "../../validators/user/products";

const router = Router();

router.get("/", validate(userPaginationQuerySchema), catchAsync(getUserCategories));
router.get("/featured", validate(userPaginationQuerySchema), catchAsync(getUserFeaturedCategories));

export default router;
