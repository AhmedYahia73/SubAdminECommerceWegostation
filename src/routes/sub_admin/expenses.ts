import { Router } from "express";
import {
  createExpense,
  deleteExpense,
  getExpenseById,
  listExpenses,
  updateExpense,
} from "../../controllers/sub_admin/expenses";
import { catchAsync } from "../../utils/catchAsync";
import { checkPermission } from "../../middlewares/checkpermission";
import { validate } from "../../middlewares/validation";
import { createExpenseSchema, updateExpenseSchema } from "../../validators/sub_admin/expenses";

const router = Router();
router.get("/", checkPermission("expenses", "view"), catchAsync(listExpenses));
router.get("/:id", checkPermission("expenses", "view"), catchAsync(getExpenseById));
router.post("/", checkPermission("expenses", "add"), validate(createExpenseSchema), catchAsync(createExpense));
router.put("/:id", checkPermission("expenses", "edit"), validate(updateExpenseSchema), catchAsync(updateExpense));
router.delete("/:id", checkPermission("expenses", "delete"), catchAsync(deleteExpense));
export default router;
