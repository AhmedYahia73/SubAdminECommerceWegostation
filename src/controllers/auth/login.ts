import { Request, Response } from "express";
import { admins, roles, permissions } from "../../models/schema";
import { eq, or } from "drizzle-orm";
import bcrypt from "bcrypt";
import { NotFound, UnauthorizedError, BadRequest, ForbiddenError } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { generateAdminToken } from "../../utils/auth";
import { parseActions } from "../../utils/permissions";
import { extractSubdomain, findTenantBySubdomain, getTenantDb, isSubscriptionActive } from "../../models/tenantDb";
import { getTenantUpgradeStatus } from "../../services/orderLimitService";

/**
 * Ensures a tenant database connection is available for the request.
 * If req.db is already initialized by tenantMiddleware, it is returned directly.
 * Otherwise, resolves the subdomain from the request (headers, query, hostname),
 * verifies it against the central users table and active subscription,
 * and attaches the tenant db to req.db.
 */
async function resolveTenantDb(req: Request) {
  if (req.db) {
    return req.db;
  }

  const rawSubdomain = extractSubdomain(req);
  if (!rawSubdomain) {
    throw new NotFound("Subdomain not found");
  }

  // Verify subdomain exists in central database users table (supports api-zara & zara)
  const currentTenant = await findTenantBySubdomain(rawSubdomain);
  if (!currentTenant) {
    throw new NotFound("Subdomain not found");
  }

  // Verify active subscription
  const active = isSubscriptionActive(currentTenant.start_date, currentTenant.end_date);
  if (!active) {
    throw new ForbiddenError("Tenant subscription has expired or is inactive");
  }

  const tenantDb = getTenantDb(currentTenant.subdomain);
  req.subdomain = currentTenant.subdomain;
  req.tenant = currentTenant;
  req.db = tenantDb;

  return tenantDb;
}

/**
 * Controller for Admin Login in Tenant Wildcard Schema
 * 
 * Authenticates against the tenant schema's `admin` table.
 * Supports login using either `email` or `phone` together with `password`.
 * Also accepts generic fields such as `identifier` or `emailOrPhone`.
 */
export async function login(req: Request, res: Response) {
  const db = await resolveTenantDb(req);

  const { email, phone, identifier, emailOrPhone, username, password } = req.body;

  const emailInput = email?.toString().trim();
  const phoneInput = phone?.toString().trim();
  const generalInput = (identifier || emailOrPhone || username)?.toString().trim();

  const searchConditions = [];
  if (emailInput) searchConditions.push(eq(admins.email, emailInput));
  if (phoneInput) searchConditions.push(eq(admins.phone, phoneInput));
  if (generalInput) {
    searchConditions.push(eq(admins.email, generalInput));
    searchConditions.push(eq(admins.phone, generalInput));
  }

  if (searchConditions.length === 0) {
    throw new BadRequest("Email or phone is required");
  }

  if (!password) {
    throw new BadRequest("Password is required");
  }

  // 1. Check central schema `users` (tenant owner / subAdmin) first
  const tenantUser = req.tenant;
  const matchesTenantUser =
    tenantUser &&
    ((emailInput && tenantUser.email === emailInput) ||
      (phoneInput && tenantUser.phone === phoneInput) ||
      (generalInput &&
        (tenantUser.email === generalInput || tenantUser.phone === generalInput)));

  if (matchesTenantUser && (await bcrypt.compare(password, tenantUser.password))) {
    const token = generateAdminToken({
      id: tenantUser.id,
      name: tenantUser.name,
      email: tenantUser.email,
      phone: tenantUser.phone,
    });

    const { upgrade, blocked_to_upgrade } = await getTenantUpgradeStatus(tenantUser);

    return SuccessResponse(
      res,
      {
        message: "Admin login successful",
        token,
        upgrade,
        blocked_to_upgrade,
        permissions: [],
        admin: {
          id: tenantUser.id,
          name: tenantUser.name,
          email: tenantUser.email,
          phone: tenantUser.phone,
          role_id: null,
          role_name: null,
          status: true,
          permissions: [],
        },
      },
      200
    );
  }

  // 2. Otherwise, query admin matching email OR phone in the tenant database
  const adminRows = await db
    .select({
      id: admins.id,
      name: admins.name,
      email: admins.email,
      phone: admins.phone,
      password: admins.password,
      role_id: admins.role_id,
      role_name: roles.name,
      status: admins.status,
      createdAt: admins.createdAt,
      updatedAt: admins.updatedAt,
    })
    .from(admins)
    .leftJoin(roles, eq(admins.role_id, roles.id))
    .where(searchConditions.length === 1 ? searchConditions[0] : or(...searchConditions))
    .limit(1);

  const admin = adminRows[0];

  if (!admin) {
    throw new UnauthorizedError("Invalid email/phone or password");
  }

  // Ensure admin account is active
  if (!admin.status) {
    throw new UnauthorizedError("Your admin account is inactive. Please contact the administrator.");
  }

  // Verify password with bcrypt
  const isMatch = await bcrypt.compare(password, admin.password);
  if (!isMatch) {
    throw new UnauthorizedError("Invalid email/phone or password");
  }

  // Generate JWT token
  const token = generateAdminToken({
    id: admin.id,
    name: admin.name,
    email: admin.email,
    phone: admin.phone,
  });

  const { upgrade, blocked_to_upgrade } = await getTenantUpgradeStatus(req.tenant);

  // Fetch role permissions if role_id is assigned (empty role_id grants full access)
  const rolePerms =
    admin.role_id && admin.role_id.trim() !== ""
      ? await db.select().from(permissions).where(eq(permissions.role_id, admin.role_id))
      : [];

  const formattedPermissions = rolePerms.map((p) => ({
    id: p.id,
    permission: p.permission,
    actions: parseActions(p.actions),
  }));

  return SuccessResponse(
    res,
    {
      message: "Admin login successful",
      token,
      upgrade,
      blocked_to_upgrade,
      permissions: formattedPermissions,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        phone: admin.phone,
        role_id: admin.role_id,
        role_name: admin.role_name,
        status: admin.status,
        permissions: formattedPermissions,
      },
    },
    200
  );
}

// Aliases for compatibility
export const loginTenantAdmin = login;
export const loginAdmin = login;
