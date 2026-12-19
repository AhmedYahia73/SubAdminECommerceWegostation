import { Router } from "express";
import { getPosStatus } from "../../controllers/sub_admin/pos";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";

const router = Router();
router.get("/", checkPermission(), catchAsync(getPosStatus));
export default router;
