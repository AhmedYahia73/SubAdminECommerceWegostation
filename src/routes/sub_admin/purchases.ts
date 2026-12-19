import { Router } from "express";
import {
  createPurchase,
  deletePurchase,
  getPurchaseById,
  listPurchases,
  searchPurchaseProducts,
  updatePurchase,
} from "../../controllers/sub_admin/purchases";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { uploadSingleImage } from "../../middlewares/upload";
import { validate } from "../../middlewares/validation";
import { createPurchaseSchema, updatePurchaseSchema } from "../../validators/sub_admin/purchases";

const router = Router();
router.get("/products", checkPermission(), catchAsync(searchPurchaseProducts));
router.get("/", checkPermission(), catchAsync(listPurchases));
router.get("/:id", checkPermission(), catchAsync(getPurchaseById));
router.post(
  "/",
  checkPermission(),
  uploadSingleImage("receiptImage"),
  validate(createPurchaseSchema),
  catchAsync(createPurchase)
);
router.put(
  "/:id",
  checkPermission(),
  uploadSingleImage("receiptImage"),
  validate(updatePurchaseSchema),
  catchAsync(updatePurchase)
);
router.delete("/:id", checkPermission(), catchAsync(deletePurchase));
export default router;
