import { Router } from "express";
import {
  getAllDiscounts,
  getDiscountsSelection,
  getDiscountById,
  createDiscount,
  updateDiscount,
  deleteDiscount,
  bulkDeleteDiscounts,
  applyDiscountToProducts,
  applyDiscountToCategories,
} from "../../controllers/sub_admin/discounts";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createDiscountSchema,
  updateDiscountSchema,
  discountIdParamSchema,
  applyDiscountToProductsSchema,
  applyDiscountToCategoriesSchema,
} from "../../validators/sub_admin/discounts";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

router.post("/bulk-delete", checkPermission("discounts", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteDiscounts));
router.delete("/bulk", checkPermission("discounts", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteDiscounts));
router.post(
  "/apply-products",
  checkPermission("discounts", "apply"),
  validate(applyDiscountToProductsSchema),
  catchAsync(applyDiscountToProducts)
);
router.post(
  "/apply-categories",
  checkPermission("discounts", "apply"),
  validate(applyDiscountToCategoriesSchema),
  catchAsync(applyDiscountToCategories)
);

router.get("/", checkPermission("discounts", "view"), catchAsync(getAllDiscounts));
router.get("/select", checkPermission("discounts", ["view", "add", "edit"]), catchAsync(getDiscountsSelection));
router.get("/:id", checkPermission("discounts", "view"), validate(discountIdParamSchema), catchAsync(getDiscountById));
router.post("/", checkPermission("discounts", "add"), validate(createDiscountSchema), catchAsync(createDiscount));
router.put("/:id", checkPermission("discounts", "edit"), validate(updateDiscountSchema), catchAsync(updateDiscount));
router.delete("/:id", checkPermission("discounts", "delete"), validate(discountIdParamSchema), catchAsync(deleteDiscount));

export default router;
