import { Router } from "express";
import {
  getAllRoles,
  getRolesSelection,
  getPermissionsSelection,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
  bulkDeleteRoles,
  createPermission,
  updatePermission,
  deletePermission,
} from "../../controllers/sub_admin/roles";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkPermission } from "../../middlewares/checkpermission";
import {
  createRoleSchema,
  updateRoleSchema,
  roleIdParamSchema,
  createPermissionSchema,
  updatePermissionSchema,
  permissionIdParamSchema,
} from "../../validators/sub_admin/roles";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

// Bulk delete operations (MUST precede /:id)
router.post("/bulk-delete", checkPermission("roles", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteRoles));
router.delete("/bulk", checkPermission("roles", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteRoles));

// Individual Permission operations (MUST precede /:id)
router.get("/permissions", checkPermission("roles", ["view", "add", "edit"]), catchAsync(getPermissionsSelection));
router.put("/permissions/:permissionId", checkPermission("roles", "edit"), validate(updatePermissionSchema), catchAsync(updatePermission));
router.delete("/permissions/:permissionId", checkPermission("roles", "delete"), validate(permissionIdParamSchema), catchAsync(deletePermission));

// Role queries & selection
router.get("/", checkPermission("roles", "view"), catchAsync(getAllRoles));
router.get("/select", checkPermission("roles", ["view", "add", "edit"]), catchAsync(getRolesSelection));

// Role CRUD
router.get("/:id", checkPermission("roles", "view"), validate(roleIdParamSchema), catchAsync(getRoleById));
router.post("/", checkPermission("roles", "add"), validate(createRoleSchema), catchAsync(createRole));
router.put("/:id", checkPermission("roles", "edit"), validate(updateRoleSchema), catchAsync(updateRole));
router.delete("/:id", checkPermission("roles", "delete"), validate(roleIdParamSchema), catchAsync(deleteRole));

// Add permission to specific role
router.post("/:id/permissions", checkPermission("roles", "edit"), validate(createPermissionSchema), catchAsync(createPermission));

export default router;
