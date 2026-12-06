import { Router } from "express";
import {
  getAllBrands,
  getBrandsSelection,
  getBrandById,
  createBrand,
  updateBrand,
  deleteBrand,
  bulkDeleteBrands,
} from "../../controllers/sub_admin/brands";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createBrandSchema,
  updateBrandSchema,
  brandIdParamSchema,
} from "../../validators/sub_admin/brands";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";
import { uploadSingleImage } from "../../middlewares/upload";

const router = Router();

router.post("/bulk-delete", checkPermission("brands", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteBrands));
router.delete("/bulk", checkPermission("brands", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteBrands));

router.get("/", checkPermission("brands", "view"), catchAsync(getAllBrands));
router.get("/select", checkPermission("brands", ["view", "add", "edit"]), catchAsync(getBrandsSelection));
router.get("/:id", checkPermission("brands", "view"), validate(brandIdParamSchema), catchAsync(getBrandById));
router.post("/", checkPermission("brands", "add"), uploadSingleImage("logo"), validate(createBrandSchema), catchAsync(createBrand));
router.put("/:id", checkPermission("brands", "edit"), uploadSingleImage("logo"), validate(updateBrandSchema), catchAsync(updateBrand));
router.delete("/:id", checkPermission("brands", "delete"), validate(brandIdParamSchema), catchAsync(deleteBrand));

export default router;
