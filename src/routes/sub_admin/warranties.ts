import { Router } from "express";
import {
  getAllWarranties,
  getWarrantiesSelection,
  getWarrantyById,
  createWarranty,
  updateWarranty,
  deleteWarranty,
  bulkDeleteWarranties,
} from "../../controllers/sub_admin/warranties";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createWarrantySchema,
  updateWarrantySchema,
  warrantyIdParamSchema,
} from "../../validators/sub_admin/warranties";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";
import { uploadSingleImage } from "../../middlewares/upload";

const router = Router();

router.post("/bulk-delete", checkPermission("warranties", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteWarranties));
router.delete("/bulk", checkPermission("warranties", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteWarranties));

router.get("/", checkPermission("warranties", "view"), catchAsync(getAllWarranties));
router.get("/select", checkPermission("warranties", ["view", "add", "edit"]), catchAsync(getWarrantiesSelection));
router.get("/:id", checkPermission("warranties", "view"), validate(warrantyIdParamSchema), catchAsync(getWarrantyById));
router.post("/", checkPermission("warranties", "add"), uploadSingleImage("logo"), validate(createWarrantySchema), catchAsync(createWarranty));
router.put("/:id", checkPermission("warranties", "edit"), uploadSingleImage("logo"), validate(updateWarrantySchema), catchAsync(updateWarranty));
router.delete("/:id", checkPermission("warranties", "delete"), validate(warrantyIdParamSchema), catchAsync(deleteWarranty));

export default router;
