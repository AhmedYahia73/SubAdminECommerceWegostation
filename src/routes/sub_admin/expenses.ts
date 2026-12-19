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
router.get("/", checkPermission(), catchAsync(listExpenses));
router.get("/:id", checkPermission(), catchAsync(getExpenseById));
router.post("/", checkPermission(), validate(createExpenseSchema), catchAsync(createExpense));
router.put("/:id", checkPermission(), validate(updateExpenseSchema), catchAsync(updateExpense));
router.delete("/:id", checkPermission(), catchAsync(deleteExpense));
export default router;
