import { Request, Response } from "express";
import { and, eq, ne } from "drizzle-orm";
import bcrypt from "bcrypt";
import { admins, roles } from "../../models/schema";
import { centralDb } from "../../models/centralDb";
import { users } from "../../models/central/users";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";

const adminProfileSelect = {
  id: admins.id,
  name: admins.name,
  email: admins.email,
  phone: admins.phone,
  role_id: admins.role_id,
  role_name: roles.name,
  status: admins.status,
  createdAt: admins.createdAt,
  updatedAt: admins.updatedAt,
};

// 1. Get Authenticated Sub-Admin Profile
export async function getAdminProfile(req: Request, res: Response) {
  const db = req.db;
  const adminId = req.user!.id;

  if (req.tenant && req.tenant.id === adminId) {
    return SuccessResponse(
      res,
      {
        admin: {
          id: req.tenant.id,
          name: req.tenant.name,
          email: req.tenant.email,
          phone: req.tenant.phone,
          role_id: null,
          role_name: null,
          status: true,
          createdAt: req.tenant.createdAt,
          updatedAt: req.tenant.updatedAt,
        },
      },
      200
    );
  }

  const [admin] = await db
    .select(adminProfileSelect)
    .from(admins)
    .leftJoin(roles, eq(admins.role_id, roles.id))
    .where(eq(admins.id, adminId))
    .limit(1);

  if (!admin) {
    throw new NotFound("Admin not found");
  }

  return SuccessResponse(res, { admin }, 200);
}

// 2. Update Authenticated Sub-Admin Profile
export async function updateAdminProfile(req: Request, res: Response) {
  const db = req.db;
  const adminId = req.user!.id;
  const { name, email, phone, password } = req.body as {
    name?: string;
    email?: string;
    phone?: string;
    password?: string;
  };

  if (req.tenant && req.tenant.id === adminId) {
    const trimmedName = name?.trim();
    const trimmedEmail = email?.trim();
    const trimmedPhone = phone?.trim();

    if (trimmedEmail && trimmedEmail !== req.tenant.email) {
      const [emailTaken] = await centralDb
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, trimmedEmail), ne(users.id, adminId)))
        .limit(1);

      if (emailTaken) {
        throw new ConflictError("Email already in use by another user");
      }
    }

    if (trimmedPhone && trimmedPhone !== req.tenant.phone) {
      const [phoneTaken] = await centralDb
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.phone, trimmedPhone), ne(users.id, adminId)))
        .limit(1);

      if (phoneTaken) {
        throw new ConflictError("Phone number already in use by another user");
      }
    }

    const updateData: Partial<typeof users.$inferInsert> = {};
    if (trimmedName !== undefined) updateData.name = trimmedName;
    if (trimmedEmail !== undefined) updateData.email = trimmedEmail;
    if (trimmedPhone !== undefined) updateData.phone = trimmedPhone;
    if (password !== undefined && password !== "") {
      updateData.password = await bcrypt.hash(password, 10);
    }

    if (Object.keys(updateData).length > 0) {
      await centralDb.update(users).set(updateData).where(eq(users.id, adminId));
    }

    const [updatedUser] = await centralDb
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(eq(users.id, adminId))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Profile updated successfully",
        admin: updatedUser
          ? {
              ...updatedUser,
              role_id: null,
              role_name: null,
              status: true,
            }
          : null,
      },
      200
    );
  }

  const [existing] = await db
    .select()
    .from(admins)
    .where(eq(admins.id, adminId))
    .limit(1);

  if (!existing) {
    throw new NotFound("Admin not found");
  }

  const trimmedName = name?.trim();
  const trimmedEmail = email?.trim();
  const trimmedPhone = phone?.trim();

  if (trimmedEmail && trimmedEmail !== existing.email) {
    const [emailTaken] = await db
      .select({ id: admins.id })
      .from(admins)
      .where(and(eq(admins.email, trimmedEmail), ne(admins.id, adminId)))
      .limit(1);

    if (emailTaken) {
      throw new ConflictError("Email already in use by another admin");
    }
  }

  if (trimmedPhone && trimmedPhone !== existing.phone) {
    const [phoneTaken] = await db
      .select({ id: admins.id })
      .from(admins)
      .where(and(eq(admins.phone, trimmedPhone), ne(admins.id, adminId)))
      .limit(1);

    if (phoneTaken) {
      throw new ConflictError("Phone number already in use by another admin");
    }
  }

  const updateData: Partial<typeof admins.$inferInsert> = {};
  if (trimmedName !== undefined) updateData.name = trimmedName;
  if (trimmedEmail !== undefined) updateData.email = trimmedEmail;
  if (trimmedPhone !== undefined) updateData.phone = trimmedPhone;
  if (password !== undefined && password !== "") {
    updateData.password = await bcrypt.hash(password, 10);
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(admins).set(updateData).where(eq(admins.id, adminId));
  }

  const [updatedAdmin] = await db
    .select(adminProfileSelect)
    .from(admins)
    .leftJoin(roles, eq(admins.role_id, roles.id))
    .where(eq(admins.id, adminId))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Profile updated successfully",
      admin: updatedAdmin,
    },
    200
  );
}
