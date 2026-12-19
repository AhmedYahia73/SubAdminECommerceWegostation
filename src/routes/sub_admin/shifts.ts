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
router.get("/select", checkPermission(), catchAsync(selectShifts));
router.get("/", checkPermission(), catchAsync(listShifts));
router.get("/:id", checkPermission(), catchAsync(getShiftById));
router.post("/", checkPermission(), validate(createShiftSchema), catchAsync(createShift));
router.put("/:id", checkPermission(), validate(updateShiftSchema), catchAsync(updateShift));
router.delete("/:id", checkPermission(), catchAsync(deleteShift));
export default router;
