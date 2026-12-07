"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkPermission = exports.checkOnlyAdmin = void 0;
const Errors_1 = require("../Errors");
const auth_1 = require("../utils/auth");
const schema_1 = require("../models/schema");
const drizzle_orm_1 = require("drizzle-orm");
const permissions_1 = require("../utils/permissions");
/**
 * Authenticates the admin from JWT / req.user, verifies active status in tenant `admin` table,
 * attaches `req.user`, and returns the admin record.
 */
async function authenticateAdmin(req) {
    let userId = req.user?.id;
    if (!userId) {
        const authHeader = req.headers.authorization;
        let token;
        if (authHeader && authHeader.startsWith("Bearer ")) {
            token = authHeader.split(" ")[1];
        }
        else if (req.cookies?.token) {
            token = req.cookies.token;
        }
        if (!token) {
            throw new Errors_1.UnauthorizedError("Authentication token is required");
        }
        const decoded = (0, auth_1.verifyToken)(token);
        userId = decoded.id;
    }
    if (!req.db) {
        throw new Errors_1.UnauthorizedError("Tenant database connection not initialized");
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
            role_id: null,
            status: true,
        };
    }
    const adminRows = await req.db
        .select({
        id: schema_1.admins.id,
        name: schema_1.admins.name,
        email: schema_1.admins.email,
        phone: schema_1.admins.phone,
        role_id: schema_1.admins.role_id,
        status: schema_1.admins.status,
    })
        .from(schema_1.admins)
        .where((0, drizzle_orm_1.eq)(schema_1.admins.id, userId))
        .limit(1);
    if (!adminRows[0]) {
        throw new Errors_1.UnauthorizedError("Access denied: User does not exist in admin table");
    }
    if (!adminRows[0].status) {
        throw new Errors_1.UnauthorizedError("Access denied: Admin account is inactive (status = false)");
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
const checkOnlyAdmin = () => {
    return async (req, _res, next) => {
        try {
            await authenticateAdmin(req);
            return next();
        }
        catch (error) {
            next(error);
        }
    };
};
exports.checkOnlyAdmin = checkOnlyAdmin;
/**
 * Enforces role-based permissions for a given `sub_admin` module and action(s).
 * - If `admin.role_id` is empty/null, all modules and actions are allowed.
 * - If the role has `"all"` in `actions` for the module, all actions on that module are allowed.
 * - Otherwise, returns 403 Forbidden if the module or action is not granted.
 */
const checkPermission = (moduleName, requiredAction) => {
    return async (req, _res, next) => {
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
                permission: schema_1.permissions.permission,
                actions: schema_1.permissions.actions,
            })
                .from(schema_1.permissions)
                .where((0, drizzle_orm_1.eq)(schema_1.permissions.role_id, admin.role_id));
            const modulePerm = rolePerms.find((p) => p.permission === moduleName);
            if (!modulePerm) {
                throw new Errors_1.ForbiddenError(`Access denied: You do not have permission to access ${moduleName}`);
            }
            const allowedActions = (0, permissions_1.parseActions)(modulePerm.actions);
            if (allowedActions.includes("all")) {
                return next();
            }
            if (requiredAction) {
                const requiredList = Array.isArray(requiredAction) ? requiredAction : [requiredAction];
                // Support "create" as a backward-compatible alias for "add" (for existing seeded roles)
                const expandedRequired = requiredList.flatMap((a) => (a === "add" ? ["add", "create"] : [a]));
                const hasAction = expandedRequired.some((action) => allowedActions.includes(action));
                if (!hasAction) {
                    throw new Errors_1.ForbiddenError(`Access denied: You do not have permission to perform '${requiredList.join(" / ")}' on ${moduleName}`);
                }
            }
            return next();
        }
        catch (error) {
            next(error);
        }
    };
};
exports.checkPermission = checkPermission;
