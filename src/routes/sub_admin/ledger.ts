import { Router } from "express";
import { listLedger } from "../../controllers/sub_admin/ledger";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";

const router = Router();
router.get("/", checkPermission("ledger", "view"), catchAsync(listLedger));
export default router;
