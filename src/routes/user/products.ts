import { Router } from "express";
import {
  getUserProducts,
  getUserDiscountedProducts,
  getUserFlashDiscountProducts,
  getUserProductById,
  getUserProductVariant,
} from "../../controllers/user/products";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import {
  userPaginationQuerySchema,
  userProductsQuerySchema,
  userProductIdParamSchema,
  userProductVariantSchema,
} from "../../validators/user/products";

const router = Router();

router.get("/", validate(userProductsQuerySchema), catchAsync(getUserProducts));
router.get("/discounts", validate(userPaginationQuerySchema), catchAsync(getUserDiscountedProducts));
router.get("/flash-discounts", validate(userPaginationQuerySchema), catchAsync(getUserFlashDiscountProducts));
router.post("/variant", validate(userProductVariantSchema), catchAsync(getUserProductVariant));
router.get("/:id", validate(userProductIdParamSchema), catchAsync(getUserProductById));

export default router;
