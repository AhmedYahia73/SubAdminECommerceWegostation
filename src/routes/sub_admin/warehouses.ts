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
router.get("/select", checkPermission("warehouses", ["view", "add", "edit"]), catchAsync(selectWarehouses));
router.get("/", checkPermission("warehouses", "view"), catchAsync(listWarehouses));
router.get("/:id/stock", checkPermission("warehouses", "view"), catchAsync(getWarehouseStock));
router.get("/:id", checkPermission("warehouses", "view"), catchAsync(getWarehouseById));
router.post("/", checkPermission("warehouses", "add"), validate(createWarehouseSchema), catchAsync(createWarehouse));
router.put("/:id", checkPermission("warehouses", "edit"), validate(updateWarehouseSchema), catchAsync(updateWarehouse));
router.delete("/:id", checkPermission("warehouses", "delete"), catchAsync(deleteWarehouse));
export default router;
