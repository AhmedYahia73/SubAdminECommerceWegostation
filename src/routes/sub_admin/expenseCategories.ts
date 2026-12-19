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
router.get("/select", checkPermission(), catchAsync(selectExpenseCategories));
router.get("/", checkPermission(), catchAsync(listExpenseCategories));
router.get("/:id", checkPermission(), catchAsync(getExpenseCategoryById));
router.post(
  "/",
  checkPermission(),
  validate(createExpenseCategorySchema),
  catchAsync(createExpenseCategory)
);
router.put(
  "/:id",
  checkPermission(),
  validate(updateExpenseCategorySchema),
  catchAsync(updateExpenseCategory)
);
router.delete("/:id", checkPermission(), catchAsync(deleteExpenseCategory));
export default router;
