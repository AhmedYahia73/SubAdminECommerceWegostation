import { Router } from "express";
import {
  createFinancialAccount,
  deleteFinancialAccount,
  getFinancialAccountById,
  listFinancialAccounts,
  selectFinancialAccounts,
  updateFinancialAccount,
} from "../../controllers/sub_admin/financialAccounts";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { uploadSingleImage } from "../../middlewares/upload";
import { validate } from "../../middlewares/validation";
import {
  createFinancialAccountSchema,
  updateFinancialAccountSchema,
} from "../../validators/sub_admin/financialAccounts";

const router = Router();
router.get("/select", checkPermission(), catchAsync(selectFinancialAccounts));
router.get("/", checkPermission(), catchAsync(listFinancialAccounts));
router.get("/:id", checkPermission(), catchAsync(getFinancialAccountById));
router.post(
  "/",
  checkPermission(),
  uploadSingleImage("icon"),
  validate(createFinancialAccountSchema),
  catchAsync(createFinancialAccount)
);
router.put(
  "/:id",
  checkPermission(),
  uploadSingleImage("icon"),
  validate(updateFinancialAccountSchema),
  catchAsync(updateFinancialAccount)
);
router.delete("/:id", checkPermission(), catchAsync(deleteFinancialAccount));
export default router;
