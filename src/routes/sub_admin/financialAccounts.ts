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
router.get("/select", checkPermission("financial_accounts", ["view", "add", "edit"]), catchAsync(selectFinancialAccounts));
router.get("/", checkPermission("financial_accounts", "view"), catchAsync(listFinancialAccounts));
router.get("/:id", checkPermission("financial_accounts", "view"), catchAsync(getFinancialAccountById));
router.post(
  "/",
  checkPermission("financial_accounts", "add"),
  uploadSingleImage("icon"),
  validate(createFinancialAccountSchema),
  catchAsync(createFinancialAccount)
);
router.put(
  "/:id",
  checkPermission("financial_accounts", "edit"),
  uploadSingleImage("icon"),
  validate(updateFinancialAccountSchema),
  catchAsync(updateFinancialAccount)
);
router.delete("/:id", checkPermission("financial_accounts", "delete"), catchAsync(deleteFinancialAccount));
export default router;
