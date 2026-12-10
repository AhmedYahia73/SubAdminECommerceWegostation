import { Request, Response } from "express";
import crypto from "crypto";
import { admins, customers, roles, permissions } from "../../models/schema";
import { users } from "../../models/central/users";
import { eq, or } from "drizzle-orm";
import bcrypt from "bcrypt";
import { NotFound, UnauthorizedError, BadRequest, ForbiddenError } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { generateAdminToken } from "../../utils/auth";
import { parseActions } from "../../utils/permissions";
import {
  centralDb,
  extractSubdomain,
  findTenantBySubdomain,
  getTenantDb,
  isSubscriptionActive,
} from "../../models/tenantDb";
import { getTenantUpgradeStatus } from "../../services/orderLimitService";
import { sendPasswordResetCodeEmail } from "../../utils/sendEmails";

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

function isResetCodeMatch(storedCode: string | null | undefined, providedCode: string): boolean {
  if (!storedCode) return false;
  const expectedBuf = Buffer.from(storedCode, "utf8");
  const providedBuf = Buffer.from(providedCode.trim(), "utf8");
  return (
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf)
  );
}

async function handleForgotPassword(
  db: any,
  table: typeof admins | typeof customers,
  email: string,
  notFoundMessage: string
) {
  const normalizedEmail = email.trim().toLowerCase();
  const [account] = await db
    .select({ id: table.id, name: table.name, email: table.email })
    .from(table)
    .where(eq(table.email, normalizedEmail))
    .limit(1);

  if (!account) {
    throw new NotFound(notFoundMessage);
  }

  const code = String(crypto.randomInt(100000, 1000000));
  await db.update(table).set({ code }).where(eq(table.id, account.id));

  await sendPasswordResetCodeEmail({
    to: account.email,
    userName: account.name,
    code,
    db,
  });

  return {
    message: "Password reset code sent to your email",
    email: account.email,
  };
}

async function handleVerifyResetCode(
  db: any,
  table: typeof admins | typeof customers,
  email: string,
  code: string
): Promise<boolean> {
  const normalizedEmail = email.trim().toLowerCase();
  const [account] = await db
    .select({ code: table.code })
    .from(table)
    .where(eq(table.email, normalizedEmail))
    .limit(1);

  return Boolean(account && isResetCodeMatch(account.code, code));
}

async function handleResetPassword(
  db: any,
  table: typeof admins | typeof customers,
  email: string,
  code: string,
  newPassword: string
) {
  const normalizedEmail = email.trim().toLowerCase();
  const [account] = await db
    .select({ id: table.id, email: table.email, code: table.code })
    .from(table)
    .where(eq(table.email, normalizedEmail))
    .limit(1);

  if (!account || !isResetCodeMatch(account.code, code)) {
    throw new BadRequest("Invalid email or verification code");
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);
  await db
    .update(table)
    .set({ password: hashedPassword, code: null })
    .where(eq(table.id, account.id));

  return { hashedPassword, normalizedEmail };
}

export async function adminForgotPassword(req: Request, res: Response) {
  const db = await resolveTenantDb(req);
  const { email } = req.body as { email: string };
  const result = await handleForgotPassword(db, admins, email, "Admin not found");
  return SuccessResponse(res, result, 200);
}

export async function adminVerifyResetCode(req: Request, res: Response) {
  const db = await resolveTenantDb(req);
  const { email, code } = req.body as { email: string; code: string };
  const valid = await handleVerifyResetCode(db, admins, email, code);
  return SuccessResponse(res, { valid }, 200);
}

export async function adminResetPassword(req: Request, res: Response) {
  const db = await resolveTenantDb(req);
  const { email, code, new_password } = req.body as {
    email: string;
    code: string;
    new_password: string;
  };

  const { hashedPassword, normalizedEmail } = await handleResetPassword(
    db,
    admins,
    email,
    code,
    new_password
  );

  // Keep central `users` owner password in sync if the tenant owner reset their password
  if (req.tenant && req.tenant.email.trim().toLowerCase() === normalizedEmail) {
    await centralDb
      .update(users)
      .set({ password: hashedPassword })
      .where(eq(users.id, req.tenant.id));
  }

  return SuccessResponse(res, { message: "Password has been reset successfully" }, 200);
}

export async function customerForgotPassword(req: Request, res: Response) {
  const db = await resolveTenantDb(req);
  const { email } = req.body as { email: string };
  const result = await handleForgotPassword(db, customers, email, "Customer not found");
  return SuccessResponse(res, result, 200);
}

export async function customerVerifyResetCode(req: Request, res: Response) {
  const db = await resolveTenantDb(req);
  const { email, code } = req.body as { email: string; code: string };
  const valid = await handleVerifyResetCode(db, customers, email, code);
  return SuccessResponse(res, { valid }, 200);
}

export async function customerResetPassword(req: Request, res: Response) {
  const db = await resolveTenantDb(req);
  const { email, code, new_password } = req.body as {
    email: string;
    code: string;
    new_password: string;
  };

  await handleResetPassword(db, customers, email, code, new_password);
  return SuccessResponse(res, { message: "Password has been reset successfully" }, 200);
}
