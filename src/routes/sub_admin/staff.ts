import { Router } from "express";
import {
  getAllStaff,
  getStaffLists,
  getStaffSelection,
  getStaffById,
  createStaff,
  updateStaff,
  deleteStaff,
  bulkDeleteStaff,
} from "../../controllers/sub_admin/staff";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createStaffSchema,
  updateStaffSchema,
  staffIdParamSchema,
} from "../../validators/sub_admin/staff";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

router.post("/bulk-delete", checkPermission("staff", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteStaff));
router.delete("/bulk", checkPermission("staff", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteStaff));

router.get("/", checkPermission("staff", "view"), catchAsync(getAllStaff));
router.get("/lists", checkPermission("staff", ["view", "add", "edit"]), catchAsync(getStaffLists));
router.get("/select", checkPermission("staff", ["view", "add", "edit"]), catchAsync(getStaffSelection));
router.get("/:id", checkPermission("staff", "view"), validate(staffIdParamSchema), catchAsync(getStaffById));
router.post("/", checkPermission("staff", "add"), validate(createStaffSchema), catchAsync(createStaff));
router.put("/:id", checkPermission("staff", "edit"), validate(updateStaffSchema), catchAsync(updateStaff));
router.delete("/:id", checkPermission("staff", "delete"), validate(staffIdParamSchema), catchAsync(deleteStaff));

export default router;
