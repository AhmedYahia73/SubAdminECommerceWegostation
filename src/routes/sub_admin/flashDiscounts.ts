import { Router } from "express";
import {
  getAllFlashDiscounts,
  getFlashDiscountsSelection,
  getFlashDiscountById,
  createFlashDiscount,
  updateFlashDiscount,
  deleteFlashDiscount,
  bulkDeleteFlashDiscounts,
  applyFlashDiscountToProducts,
  applyFlashDiscountToCategories,
} from "../../controllers/sub_admin/flashDiscounts";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createFlashDiscountSchema,
  updateFlashDiscountSchema,
  flashDiscountIdParamSchema,
  applyFlashDiscountToProductsSchema,
  applyFlashDiscountToCategoriesSchema,
} from "../../validators/sub_admin/flashDiscounts";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

router.post("/bulk-delete", checkPermission("flash_discounts", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteFlashDiscounts));
router.delete("/bulk", checkPermission("flash_discounts", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteFlashDiscounts));
router.post(
  "/apply-products",
  checkPermission("flash_discounts", "apply"),
  validate(applyFlashDiscountToProductsSchema),
  catchAsync(applyFlashDiscountToProducts)
);
router.post(
  "/apply-categories",
  checkPermission("flash_discounts", "apply"),
  validate(applyFlashDiscountToCategoriesSchema),
  catchAsync(applyFlashDiscountToCategories)
);

router.get("/", checkPermission("flash_discounts", "view"), catchAsync(getAllFlashDiscounts));
router.get("/select", checkPermission("flash_discounts", ["view", "add", "edit"]), catchAsync(getFlashDiscountsSelection));
router.get("/:id", checkPermission("flash_discounts", "view"), validate(flashDiscountIdParamSchema), catchAsync(getFlashDiscountById));
router.post("/", checkPermission("flash_discounts", "add"), validate(createFlashDiscountSchema), catchAsync(createFlashDiscount));
router.put("/:id", checkPermission("flash_discounts", "edit"), validate(updateFlashDiscountSchema), catchAsync(updateFlashDiscount));
router.delete("/:id", checkPermission("flash_discounts", "delete"), validate(flashDiscountIdParamSchema), catchAsync(deleteFlashDiscount));

export default router;
