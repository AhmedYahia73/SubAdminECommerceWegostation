import { Router } from "express";
import {
  confirmStocking,
  getStockingById,
  listStockings,
  previewStocking,
} from "../../controllers/sub_admin/stocking";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import {
  confirmStockingSchema,
  previewStockingSchema,
} from "../../validators/sub_admin/stocking";

const router = Router();
router.post("/preview", checkPermission(), validate(previewStockingSchema), catchAsync(previewStocking));
router.post("/", checkPermission(), validate(confirmStockingSchema), catchAsync(confirmStocking));
router.get("/", checkPermission(), catchAsync(listStockings));
router.get("/:id", checkPermission(), catchAsync(getStockingById));
export default router;
