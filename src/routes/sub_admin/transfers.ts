import { Router } from "express";
import {
  createTransfer,
  getTransferById,
  listTransfers,
} from "../../controllers/sub_admin/transfers";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import { createTransferSchema } from "../../validators/sub_admin/transfers";

const router = Router();
router.get("/", checkPermission(), catchAsync(listTransfers));
router.get("/:id", checkPermission(), catchAsync(getTransferById));
router.post("/", checkPermission(), validate(createTransferSchema), catchAsync(createTransfer));
export default router;
