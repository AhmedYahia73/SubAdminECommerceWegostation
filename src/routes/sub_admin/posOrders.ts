import { Router } from "express";
import { getPosOrderById, listPosOrders } from "../../controllers/sub_admin/posOrders";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";

const router = Router();
router.get("/", checkPermission(), catchAsync(listPosOrders));
router.get("/:id", checkPermission(), catchAsync(getPosOrderById));
export default router;
