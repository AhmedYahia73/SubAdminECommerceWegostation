import { Router } from "express";
import {
  createShift,
  deleteShift,
  getShiftById,
  listShifts,
  selectShifts,
  updateShift,
} from "../../controllers/sub_admin/shifts";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { requirePosEnabled } from "../../middlewares/posGate";
import { validate } from "../../middlewares/validation";
import { createShiftSchema, updateShiftSchema } from "../../validators/sub_admin/shifts";

const router = Router();
router.use(requirePosEnabled);
router.get("/select", checkPermission("shifts", ["view", "add", "edit"]), catchAsync(selectShifts));
router.get("/", checkPermission("shifts", "view"), catchAsync(listShifts));
router.get("/:id", checkPermission("shifts", "view"), catchAsync(getShiftById));
router.post("/", checkPermission("shifts", "add"), validate(createShiftSchema), catchAsync(createShift));
router.put("/:id", checkPermission("shifts", "edit"), validate(updateShiftSchema), catchAsync(updateShift));
router.delete("/:id", checkPermission("shifts", "delete"), catchAsync(deleteShift));
export default router;
