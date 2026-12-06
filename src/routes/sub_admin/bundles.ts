import { Router } from "express";
import {
  getAllBundles,
  getBundleLists,
  getBundlesSelection,
  getBundleById,
  createBundle,
  updateBundle,
  deleteBundle,
  bulkDeleteBundles,
} from "../../controllers/sub_admin/bundles";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin } from "../../middlewares/checkpermission";
import {
  createBundleSchema,
  updateBundleSchema,
  bundleIdParamSchema,
} from "../../validators/sub_admin/bundles";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";
import { uploadFieldsImages } from "../../middlewares/upload";

const router = Router();

const bundleUpload = uploadFieldsImages([
  { name: "image", maxCount: 1 },
  { name: "gallery", maxCount: 10 },
]);

router.post("/bulk-delete", checkOnlyAdmin(), validate(bulkDeleteSchema), catchAsync(bulkDeleteBundles));
router.delete("/bulk", checkOnlyAdmin(), validate(bulkDeleteSchema), catchAsync(bulkDeleteBundles));

router.get("/", checkOnlyAdmin(), catchAsync(getAllBundles));
router.get("/lists", checkOnlyAdmin(), catchAsync(getBundleLists));
router.get("/select", checkOnlyAdmin(), catchAsync(getBundlesSelection));
router.get("/:id", checkOnlyAdmin(), validate(bundleIdParamSchema), catchAsync(getBundleById));
router.post("/", checkOnlyAdmin(), bundleUpload, validate(createBundleSchema), catchAsync(createBundle));
router.put("/:id", checkOnlyAdmin(), bundleUpload, validate(updateBundleSchema), catchAsync(updateBundle));
router.delete("/:id", checkOnlyAdmin(), validate(bundleIdParamSchema), catchAsync(deleteBundle));

export default router;
