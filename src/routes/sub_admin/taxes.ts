import { Router } from "express";
import {
  getAllTaxes,
  getTaxesSelection,
  getTaxById,
  createTax,
  updateTax,
  deleteTax,
  bulkDeleteTaxes,
  applyTaxToProducts,
  applyTaxToCategories,
} from "../../controllers/sub_admin/taxes";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createTaxSchema,
  updateTaxSchema,
  taxIdParamSchema,
  applyTaxToProductsSchema,
  applyTaxToCategoriesSchema,
} from "../../validators/sub_admin/taxes";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

router.post("/bulk-delete", checkPermission("taxes", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteTaxes));
router.delete("/bulk", checkPermission("taxes", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteTaxes));
router.post(
  "/apply-products",
  checkPermission("taxes", "apply"),
  validate(applyTaxToProductsSchema),
  catchAsync(applyTaxToProducts)
);
router.post(
  "/apply-categories",
  checkPermission("taxes", "apply"),
  validate(applyTaxToCategoriesSchema),
  catchAsync(applyTaxToCategories)
);

router.get("/", checkPermission("taxes", "view"), catchAsync(getAllTaxes));
router.get("/select", checkPermission("taxes", ["view", "add", "edit"]), catchAsync(getTaxesSelection));
router.get("/:id", checkPermission("taxes", "view"), validate(taxIdParamSchema), catchAsync(getTaxById));
router.post("/", checkPermission("taxes", "add"), validate(createTaxSchema), catchAsync(createTax));
router.put("/:id", checkPermission("taxes", "edit"), validate(updateTaxSchema), catchAsync(updateTax));
router.delete("/:id", checkPermission("taxes", "delete"), validate(taxIdParamSchema), catchAsync(deleteTax));

export default router;
