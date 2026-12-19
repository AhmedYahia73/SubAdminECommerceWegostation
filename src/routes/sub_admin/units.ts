import { Router } from "express";
import {
  createUnit,
  deleteUnit,
  getUnitById,
  listUnits,
  selectUnits,
  updateUnit,
} from "../../controllers/sub_admin/units";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import { createUnitSchema, updateUnitSchema } from "../../validators/sub_admin/units";

const router = Router();
router.get("/select", checkPermission("units", ["view", "add", "edit"]), catchAsync(selectUnits));
router.get("/", checkPermission("units", "view"), catchAsync(listUnits));
router.get("/:id", checkPermission("units", "view"), catchAsync(getUnitById));
router.post("/", checkPermission("units", "add"), validate(createUnitSchema), catchAsync(createUnit));
router.put("/:id", checkPermission("units", "edit"), validate(updateUnitSchema), catchAsync(updateUnit));
router.delete("/:id", checkPermission("units", "delete"), catchAsync(deleteUnit));
export default router;
