import { Router } from "express";
import {
  createSupplier,
  deleteSupplier,
  getSupplierById,
  getSupplierLists,
  listSuppliers,
  selectSuppliers,
  updateSupplier,
} from "../../controllers/sub_admin/suppliers";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import { createSupplierSchema, updateSupplierSchema } from "../../validators/sub_admin/suppliers";

const router = Router();
router.get("/lists", checkPermission("suppliers", ["view", "add", "edit"]), catchAsync(getSupplierLists));
router.get("/select", checkPermission("suppliers", ["view", "add", "edit"]), catchAsync(selectSuppliers));
router.get("/", checkPermission("suppliers", "view"), catchAsync(listSuppliers));
router.get("/:id", checkPermission("suppliers", "view"), catchAsync(getSupplierById));
router.post("/", checkPermission("suppliers", "add"), validate(createSupplierSchema), catchAsync(createSupplier));
router.put("/:id", checkPermission("suppliers", "edit"), validate(updateSupplierSchema), catchAsync(updateSupplier));
router.delete("/:id", checkPermission("suppliers", "delete"), catchAsync(deleteSupplier));
export default router;
