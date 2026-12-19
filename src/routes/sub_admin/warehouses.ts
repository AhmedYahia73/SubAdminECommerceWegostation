import { Router } from "express";
import {
  createWarehouse,
  deleteWarehouse,
  getWarehouseById,
  listWarehouses,
  selectWarehouses,
  updateWarehouse,
} from "../../controllers/sub_admin/warehouses";
import { getWarehouseStock } from "../../controllers/sub_admin/stock";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import { createWarehouseSchema, updateWarehouseSchema } from "../../validators/sub_admin/warehouses";

const router = Router();
router.get("/select", checkPermission(), catchAsync(selectWarehouses));
router.get("/", checkPermission(), catchAsync(listWarehouses));
router.get("/:id/stock", checkPermission(), catchAsync(getWarehouseStock));
router.get("/:id", checkPermission(), catchAsync(getWarehouseById));
router.post("/", checkPermission(), validate(createWarehouseSchema), catchAsync(createWarehouse));
router.put("/:id", checkPermission(), validate(updateWarehouseSchema), catchAsync(updateWarehouse));
router.delete("/:id", checkPermission(), catchAsync(deleteWarehouse));
export default router;
