import { Request, Response, NextFunction } from "express";
import { ForbiddenError, UnauthorizedError } from "../Errors";
import { verifyToken } from "../utils/auth";
import { admins, permissions } from "../models/schema";
import { eq } from "drizzle-orm";
import { parseActions } from "../utils/permissions";

/**
 * Authenticates the admin from JWT / req.user, verifies active status in tenant `admin` table,
 * attaches `req.user`, and returns the admin record.
 */
async function authenticateAdmin(req: Request) {
  let userId = req.user?.id;

  if (!userId) {
    const authHeader = req.headers.authorization;
    let token: string | undefined;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    } else if ((req as any).cookies?.token) {
      token = (req as any).cookies.token;
    }

    if (!token) {
      throw new UnauthorizedError("Authentication token is required");
    }

    const decoded = verifyToken(token);
    userId = decoded.id;
  }

  if (!req.db) {
    throw new UnauthorizedError("Tenant database connection not initialized");
  }

  // Central schema `users` (tenant owner / subAdmin) has full access (equivalent to empty role_id)
  if (req.tenant && req.tenant.id === userId) {
    req.user = {
      id: req.tenant.id,
      name: req.tenant.name,
      email: req.tenant.email,
      phone: req.tenant.phone,
      role: "admin",
    };

    return {
      id: req.tenant.id,
      name: req.tenant.name,
      email: req.tenant.email,
      phone: req.tenant.phone,
      role_id: null as string | null,
      status: true,
    };
  }

  const adminRows = await req.db
    .select({
      id: admins.id,
      name: admins.name,
      email: admins.email,
      phone: admins.phone,
      role_id: admins.role_id,
      status: admins.status,
    })
    .from(admins)
    .where(eq(admins.id, userId))
    .limit(1);

  if (!adminRows[0]) {
    throw new UnauthorizedError("Access denied: User does not exist in admin table");
  }

  if (!adminRows[0].status) {
    throw new UnauthorizedError("Access denied: Admin account is inactive (status = false)");
  }

  req.user = {
    id: adminRows[0].id,
    name: adminRows[0].name,
    email: adminRows[0].email,
    phone: adminRows[0].phone,
    role: "admin",
  };

  return adminRows[0];
}

export const checkOnlyAdmin = () => {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      await authenticateAdmin(req);
      return next();
    } catch (error) {
      next(error);
    }
  };
};

/**
 * Enforces role-based permissions for a given `sub_admin` module and action(s).
 * - If `admin.role_id` is empty/null, all modules and actions are allowed.
 * - If the role has `"all"` in `actions` for the module, all actions on that module are allowed.
 * - Otherwise, returns 403 Forbidden if the module or action is not granted.
 */
export const checkPermission = (moduleName?: string, requiredAction?: string | string[]) => {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const admin = await authenticateAdmin(req);

      if (!moduleName) {
        return next();
      }

      // Empty role_id grants full access to all modules and actions
      if (!admin.role_id || admin.role_id.trim() === "") {
        return next();
      }

      const rolePerms = await req.db
        .select({
          permission: permissions.permission,
          actions: permissions.actions,
        })
        .from(permissions)
        .where(eq(permissions.role_id, admin.role_id));

      const modulePerm = rolePerms.find((p) => p.permission === moduleName);
      if (!modulePerm) {
        throw new ForbiddenError(`Access denied: You do not have permission to access ${moduleName}`);
      }

      const allowedActions = parseActions(modulePerm.actions);
      if (allowedActions.includes("all")) {
        return next();
      }

      if (requiredAction) {
        const requiredList = Array.isArray(requiredAction) ? requiredAction : [requiredAction];
        // Support "create" as a backward-compatible alias for "add" (for existing seeded roles)
        const expandedRequired = requiredList.flatMap((a) => (a === "add" ? ["add", "create"] : [a]));
        const hasAction = expandedRequired.some((action) => allowedActions.includes(action));
        if (!hasAction) {
          throw new ForbiddenError(
            `Access denied: You do not have permission to perform '${requiredList.join(" / ")}' on ${moduleName}`
          );
        }
      }

      return next();
    } catch (error) {
      next(error);
    }
  };
};
