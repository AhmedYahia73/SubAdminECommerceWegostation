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
router.get("/select", checkPermission(), catchAsync(selectUnits));
router.get("/", checkPermission(), catchAsync(listUnits));
router.get("/:id", checkPermission(), catchAsync(getUnitById));
router.post("/", checkPermission(), validate(createUnitSchema), catchAsync(createUnit));
router.put("/:id", checkPermission(), validate(updateUnitSchema), catchAsync(updateUnit));
router.delete("/:id", checkPermission(), catchAsync(deleteUnit));
export default router;
