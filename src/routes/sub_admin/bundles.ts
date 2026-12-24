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
import {
  getBundleBranchPrices,
  upsertBundleBranchPrice,
} from "../../controllers/sub_admin/branchPrices";
import z from "zod";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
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

router.post("/bulk-delete", checkPermission("bundles", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteBundles));
router.delete("/bulk", checkPermission("bundles", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteBundles));

router.get("/", checkPermission("bundles", "view"), catchAsync(getAllBundles));
router.get("/lists", checkPermission("bundles", ["view", "add", "edit"]), catchAsync(getBundleLists));
router.get("/select", checkPermission("bundles", ["view", "add", "edit"]), catchAsync(getBundlesSelection));
const upsertBundleBranchPriceSchema = z.object({
  params: z.object({
    id: z.string().uuid("Invalid bundle ID"),
  }),
  body: z.object({
    branchId: z.string({ required_error: "branchId is required" }).uuid(),
    price: z.coerce.number().min(0, "price must be 0 or more"),
    active: z.boolean({ required_error: "active is required" }),
  }),
});

router.get(
  "/:id/branch-prices",
  checkPermission("bundles", "view"),
  validate(bundleIdParamSchema),
  catchAsync(getBundleBranchPrices)
);
router.put(
  "/:id/branch-prices",
  checkPermission("bundles", "edit"),
  validate(upsertBundleBranchPriceSchema),
  catchAsync(upsertBundleBranchPrice)
);
router.get("/:id", checkPermission("bundles", "view"), validate(bundleIdParamSchema), catchAsync(getBundleById));
router.post("/", checkPermission("bundles", "add"), bundleUpload, validate(createBundleSchema), catchAsync(createBundle));
router.put("/:id", checkPermission("bundles", "edit"), bundleUpload, validate(updateBundleSchema), catchAsync(updateBundle));
router.delete("/:id", checkPermission("bundles", "delete"), validate(bundleIdParamSchema), catchAsync(deleteBundle));

export default router;
