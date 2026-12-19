import { Router } from "express";
import {
  createWastedProduct,
  deleteWastedProduct,
  getWastedProductById,
  listWastedProducts,
  updateWastedProduct,
} from "../../controllers/sub_admin/wastedProducts";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import { createWasteSchema, updateWasteSchema } from "../../validators/sub_admin/wastedProducts";

const router = Router();
router.get("/", checkPermission("wasted_products", "view"), catchAsync(listWastedProducts));
router.get("/:id", checkPermission("wasted_products", "view"), catchAsync(getWastedProductById));
router.post("/", checkPermission("wasted_products", "add"), validate(createWasteSchema), catchAsync(createWastedProduct));
router.put("/:id", checkPermission("wasted_products", "edit"), validate(updateWasteSchema), catchAsync(updateWastedProduct));
router.delete("/:id", checkPermission("wasted_products", "delete"), catchAsync(deleteWastedProduct));
export default router;
