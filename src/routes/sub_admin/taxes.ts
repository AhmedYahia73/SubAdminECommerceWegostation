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
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  createTaxSchema,
  updateTaxSchema,
  taxIdParamSchema,
  applyTaxToProductsSchema,
  applyTaxToCategoriesSchema,
} from "../../validators/sub_admin/taxes";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

router.post("/bulk-delete", checkOnlyAdmin(), validate(bulkDeleteSchema), catchAsync(bulkDeleteTaxes));
router.delete("/bulk", checkOnlyAdmin(), validate(bulkDeleteSchema), catchAsync(bulkDeleteTaxes));
router.post(
  "/apply-products",
  checkOnlyAdmin(),
  validate(applyTaxToProductsSchema),
  catchAsync(applyTaxToProducts)
);
router.post(
  "/apply-categories",
  checkOnlyAdmin(),
  validate(applyTaxToCategoriesSchema),
  catchAsync(applyTaxToCategories)
);

router.get("/", checkOnlyAdmin(), catchAsync(getAllTaxes));
router.get("/select", checkOnlyAdmin(), catchAsync(getTaxesSelection));
router.get("/:id", checkOnlyAdmin(), validate(taxIdParamSchema), catchAsync(getTaxById));
router.post("/", checkOnlyAdmin(), validate(createTaxSchema), catchAsync(createTax));
router.put("/:id", checkOnlyAdmin(), validate(updateTaxSchema), catchAsync(updateTax));
router.delete("/:id", checkOnlyAdmin(), validate(taxIdParamSchema), catchAsync(deleteTax));

export default router;
