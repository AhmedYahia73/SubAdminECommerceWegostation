import { Router } from "express";
import {
  getUserProducts,
  getUserDiscountedProducts,
  getUserProductsByDiscount,
  getUserFlashDiscountProducts,
  getUserProductById,
  getUserProductVariant,
  getUserProductsByBrand,
  getUserProductUpsaling,
  getUserBestSellerProducts,
  getUserFeaturedProducts,
  reviewUserProduct,
  getUserBundles,
  getUserBundleById,
} from "../../controllers/user/products";
import { getUserProductSizeChart } from "../../controllers/user/sizeCharts";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { customerAuth } from "../../middlewares/customerAuth";
import { optionalAuth } from "../../middlewares/optionalAuth";
import {
  userPaginationQuerySchema,
  userLangQuerySchema,
  userProductsQuerySchema,
  userProductIdParamSchema,
  userProductVariantSchema,
  userProductsByBrandSchema,
  userProductsByDiscountSchema,
  userProductUpsalingSchema,
  userProductReviewSchema,
  userProductSizeChartSchema,
} from "../../validators/user/products";

const router = Router();

router.get("/", validate(userProductsQuerySchema), catchAsync(getUserProducts));
router.get("/best-seller", validate(userLangQuerySchema), catchAsync(getUserBestSellerProducts));
router.get("/product-featured", validate(userPaginationQuerySchema), catchAsync(getUserFeaturedProducts));
router.get("/discounts", validate(userPaginationQuerySchema), catchAsync(getUserDiscountedProducts));
router.get("/discounts/:discount_id", validate(userProductsByDiscountSchema), catchAsync(getUserProductsByDiscount));
router.get("/flash-discounts", validate(userPaginationQuerySchema), catchAsync(getUserFlashDiscountProducts));
router.get("/brand/:brand_id", validate(userProductsByBrandSchema), catchAsync(getUserProductsByBrand));
router.get("/upsaling/:product_id", validate(userProductUpsalingSchema), catchAsync(getUserProductUpsaling));
router.post("/variant", validate(userProductVariantSchema), catchAsync(getUserProductVariant));
router.post("/review", customerAuth, validate(userProductReviewSchema), catchAsync(reviewUserProduct));
router.get("/bundles", validate(userPaginationQuerySchema), catchAsync(getUserBundles));
router.get("/bundles/:id", validate(userProductIdParamSchema), catchAsync(getUserBundleById));
router.get("/:id/size-chart", validate(userProductSizeChartSchema), catchAsync(getUserProductSizeChart));
router.get("/:id", optionalAuth, validate(userProductIdParamSchema), catchAsync(getUserProductById));

export default router;
