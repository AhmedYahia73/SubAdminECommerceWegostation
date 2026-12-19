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
router.get("/select", checkPermission("cashiers", ["view", "add", "edit"]), catchAsync(selectCashiers));
router.get("/", checkPermission("cashiers", "view"), catchAsync(listCashiers));
router.get("/:id/shifts", checkPermission("cashier_shifts", "view"), catchAsync(getCashierShiftsByCashier));
router.post("/:id/logout", checkPermission("cashiers", "edit"), catchAsync(logoutCashier));
router.get("/:id", checkPermission("cashiers", "view"), catchAsync(getCashierById));
router.post(
  "/",
  checkPermission("cashiers", "add"),
  uploadMultipleImages("docImage", 10),
  validate(createCashierSchema),
  catchAsync(createCashier)
);
router.put(
  "/:id",
  checkPermission("cashiers", "edit"),
  uploadMultipleImages("docImage", 10),
  validate(updateCashierSchema),
  catchAsync(updateCashier)
);
router.delete("/:id", checkPermission("cashiers", "delete"), catchAsync(deleteCashier));
export default router;
