import { Router } from "express";
import {
  createCashier,
  deleteCashier,
  getCashierById,
  getCashierShiftsByCashier,
  listCashiers,
  logoutCashier,
  selectCashiers,
  updateCashier,
} from "../../controllers/sub_admin/cashiers";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { requirePosEnabled } from "../../middlewares/posGate";
import { uploadMultipleImages } from "../../middlewares/upload";
import { validate } from "../../middlewares/validation";
import { createCashierSchema, updateCashierSchema } from "../../validators/sub_admin/cashiers";

const router = Router();
router.use(requirePosEnabled);
router.get("/select", checkPermission(), catchAsync(selectCashiers));
router.get("/", checkPermission(), catchAsync(listCashiers));
router.get("/:id/shifts", checkPermission(), catchAsync(getCashierShiftsByCashier));
router.post("/:id/logout", checkPermission(), catchAsync(logoutCashier));
router.get("/:id", checkPermission(), catchAsync(getCashierById));
router.post(
  "/",
  checkPermission(),
  uploadMultipleImages("docImage", 10),
  validate(createCashierSchema),
  catchAsync(createCashier)
);
router.put(
  "/:id",
  checkPermission(),
  uploadMultipleImages("docImage", 10),
  validate(updateCashierSchema),
  catchAsync(updateCashier)
);
router.delete("/:id", checkPermission(), catchAsync(deleteCashier));
export default router;
