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
router.get("/", checkPermission(), catchAsync(listWastedProducts));
router.get("/:id", checkPermission(), catchAsync(getWastedProductById));
router.post("/", checkPermission(), validate(createWasteSchema), catchAsync(createWastedProduct));
router.put("/:id", checkPermission(), validate(updateWasteSchema), catchAsync(updateWastedProduct));
router.delete("/:id", checkPermission(), catchAsync(deleteWastedProduct));
export default router;
