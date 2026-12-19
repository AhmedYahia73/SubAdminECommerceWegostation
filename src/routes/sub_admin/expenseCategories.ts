import { Router } from "express";
import {
  createExpenseCategory,
  deleteExpenseCategory,
  getExpenseCategoryById,
  listExpenseCategories,
  selectExpenseCategories,
  updateExpenseCategory,
} from "../../controllers/sub_admin/expenseCategories";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import {
  createExpenseCategorySchema,
  updateExpenseCategorySchema,
} from "../../validators/sub_admin/expenseCategories";

const router = Router();
router.get("/select", checkPermission("expense_categories", ["view", "add", "edit"]), catchAsync(selectExpenseCategories));
router.get("/", checkPermission("expense_categories", "view"), catchAsync(listExpenseCategories));
router.get("/:id", checkPermission("expense_categories", "view"), catchAsync(getExpenseCategoryById));
router.post(
  "/",
  checkPermission("expense_categories", "add"),
  validate(createExpenseCategorySchema),
  catchAsync(createExpenseCategory)
);
router.put(
  "/:id",
  checkPermission("expense_categories", "edit"),
  validate(updateExpenseCategorySchema),
  catchAsync(updateExpenseCategory)
);
router.delete("/:id", checkPermission("expense_categories", "delete"), catchAsync(deleteExpenseCategory));
export default router;
