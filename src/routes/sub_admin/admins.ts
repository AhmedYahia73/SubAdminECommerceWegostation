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
  getAdminQr,
  loginTenantAdmin,
  adminForgotPassword,
  adminVerifyResetCode,
  adminResetPassword,
} from "../../controllers/sub_admin/admins";
import { catchAsync } from "../../utils/catchAsync";
import { validate } from "../../middlewares/validation";
import { checkOnlyAdmin, checkPermission } from "../../middlewares/checkpermission";
import {
  forgotPasswordRateLimiter,
  verifyCodeRateLimiter,
} from "../../middlewares/passwordResetRateLimiter";
import {
  forgotPasswordSchema,
  verifyResetCodeSchema,
  resetPasswordSchema,
} from "../../validators/auth";
import {
  createAdminSchema,
  updateAdminSchema,
  adminIdParamSchema,
  adminLoginSchema,
} from "../../validators/sub_admin/admins";
import { bulkDeleteSchema } from "../../validators/sub_admin/common";

const router = Router();

// Public: Admin Login & Password Reset on tenant subdomain
router.post("/login", validate(adminLoginSchema), catchAsync(loginTenantAdmin));
router.post(
  "/forgot-password",
  forgotPasswordRateLimiter,
  validate(forgotPasswordSchema),
  catchAsync(adminForgotPassword)
);
router.post(
  "/verify-code",
  verifyCodeRateLimiter,
  validate(verifyResetCodeSchema),
  catchAsync(adminVerifyResetCode)
);
router.post(
  "/reset-password",
  validate(resetPasswordSchema),
  catchAsync(adminResetPassword)
);

// Bulk delete operations (MUST precede /:id)
router.post("/bulk-delete", checkPermission("admins", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteAdmins));
router.delete("/bulk", checkPermission("admins", "delete"), validate(bulkDeleteSchema), catchAsync(bulkDeleteAdmins));

// Query operations
router.get("/qr", checkOnlyAdmin(), catchAsync(getAdminQr));
router.get("/", checkPermission("admins", "view"), catchAsync(getAllAdmins));
router.get("/lists", checkPermission("admins", ["view", "add", "edit"]), catchAsync(getAdminsLists));
router.get("/select", checkPermission("admins", ["view", "add", "edit"]), catchAsync(getAdminsSelection));

// CRUD operations
router.get("/:id", checkPermission("admins", "view"), validate(adminIdParamSchema), catchAsync(getAdminById));
router.post("/", checkPermission("admins", "add"), validate(createAdminSchema), catchAsync(createAdmin));
router.put("/:id", checkPermission("admins", "edit"), validate(updateAdminSchema), catchAsync(updateAdmin));
router.delete("/:id", checkPermission("admins", "delete"), validate(adminIdParamSchema), catchAsync(deleteAdmin));

export default router;
