import { Router } from "express";
import {
  getAllAdmins,
  getAdminsLists,
  getAdminsSelection,
  getAdminById,
  createAdmin,
  updateAdmin,
  deleteAdmin,
  bulkDeleteAdmins,
  loginTenantAdmin,
} from "../../controllers/sub_admin/admins";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createAdminSchema,
  updateAdminSchema,
  adminIdParamSchema,
  adminLoginSchema,
} from "../../validators/sub_admin/admins";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

// Public: Admin Login on tenant subdomain
router.post("/login", validate(adminLoginSchema), catchAsync(loginTenantAdmin));

// Bulk delete operations (MUST precede /:id)
router.post("/bulk-delete", checkPermission("admins", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteAdmins));
router.delete("/bulk", checkPermission("admins", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteAdmins));

// Query operations
router.get("/", checkPermission("admins", "view"), catchAsync(getAllAdmins));
router.get("/lists", checkPermission("admins", ["view", "add", "edit"]), catchAsync(getAdminsLists));
router.get("/select", checkPermission("admins", ["view", "add", "edit"]), catchAsync(getAdminsSelection));

// CRUD operations
router.get("/:id", checkPermission("admins", "view"), validate(adminIdParamSchema), catchAsync(getAdminById));
router.post("/", checkPermission("admins", "add"), validate(createAdminSchema), catchAsync(createAdmin));
router.put("/:id", checkPermission("admins", "edit"), validate(updateAdminSchema), catchAsync(updateAdmin));
router.delete("/:id", checkPermission("admins", "delete"), validate(adminIdParamSchema), catchAsync(deleteAdmin));

export default router;
