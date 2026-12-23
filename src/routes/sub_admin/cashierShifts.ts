import { Router } from "express";
import { listAllCashierShifts, selectCashierShifts } from "../../controllers/sub_admin/cashiers";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { requirePosEnabled } from "../../middlewares/posGate";

const router = Router();
router.use(requirePosEnabled);
router.get("/select", checkPermission("cashier_shifts", "view"), catchAsync(selectCashierShifts));
router.get("/", checkPermission("cashier_shifts", "view"), catchAsync(listAllCashierShifts));
export default router;
