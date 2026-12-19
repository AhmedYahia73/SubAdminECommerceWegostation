import { Router } from "express";
import {
  createSupplier,
  deleteSupplier,
  getSupplierById,
  listSuppliers,
  selectSuppliers,
  updateSupplier,
} from "../../controllers/sub_admin/suppliers";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import { createSupplierSchema, updateSupplierSchema } from "../../validators/sub_admin/suppliers";

const router = Router();
router.get("/select", checkPermission(), catchAsync(selectSuppliers));
router.get("/", checkPermission(), catchAsync(listSuppliers));
router.get("/:id", checkPermission(), catchAsync(getSupplierById));
router.post("/", checkPermission(), validate(createSupplierSchema), catchAsync(createSupplier));
router.put("/:id", checkPermission(), validate(updateSupplierSchema), catchAsync(updateSupplier));
router.delete("/:id", checkPermission(), catchAsync(deleteSupplier));
export default router;
