import { Request, Response } from "express";
import { and, eq, ne } from "drizzle-orm";
import bcrypt from "bcrypt";
import fs from "fs/promises";
import { customers } from "../../models/schema";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { deleteImage, uploadImage } from "../../services/imageService";

const customerProfileSelect = {
  id: customers.id,
  name: customers.name,
  phone: customers.phone,
  email: customers.email,
  order_num: customers.order_num,
  order_sum: customers.order_sum,
  image: customers.image,
  createdAt: customers.createdAt,
  updatedAt: customers.updatedAt,
};

// 1. Get Authenticated Customer Profile
export async function getCustomerProfile(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;

  const [customer] = await db
    .select(customerProfileSelect)
    .from(customers)
    .where(eq(customers.id, customerId))
    .limit(1);

  if (!customer) {
    throw new NotFound("Customer not found");
  }

  return SuccessResponse(res, { customer }, 200);
}

// 2. Update Authenticated Customer Profile
export async function updateCustomerProfile(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;

  try {
    const { name, phone, email, password, image } = req.body as {
      name?: string;
      phone?: string;
      email?: string;
      password?: string;
      image?: string | null;
    };

    const [existing] = await db
      .select()
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1);

    if (!existing) {
      throw new NotFound("Customer not found");
    }

    const trimmedEmail = email?.trim();
    const trimmedPhone = phone?.trim();
    const trimmedName = name?.trim();

    if (trimmedEmail && trimmedEmail !== existing.email) {
      const [emailTaken] = await db
        .select({ id: customers.id })
        .from(customers)
        .where(and(eq(customers.email, trimmedEmail), ne(customers.id, customerId)))
        .limit(1);

      if (emailTaken) {
        throw new ConflictError("Email already exists");
      }
    }

    if (trimmedPhone && trimmedPhone !== existing.phone) {
      const [phoneTaken] = await db
        .select({ id: customers.id })
        .from(customers)
        .where(and(eq(customers.phone, trimmedPhone), ne(customers.id, customerId)))
        .limit(1);

      if (phoneTaken) {
        throw new ConflictError("Phone already exists");
      }
    }

    const updateData: Partial<typeof customers.$inferInsert> = {};
    if (trimmedName !== undefined) updateData.name = trimmedName;
    if (trimmedPhone !== undefined) updateData.phone = trimmedPhone;
    if (trimmedEmail !== undefined) updateData.email = trimmedEmail;
    if (password !== undefined && password !== "") {
      updateData.password = await bcrypt.hash(password, 10);
    }

    // Delete old image from server first, then upload new or clear image if null/empty
    if (image !== undefined && image !== existing.image) {
      if (existing.image) {
        await deleteImage(existing.image);
      }
      if (image) {
        updateData.image = await uploadImage(req, image, "uploads");
      } else {
        updateData.image = null;
      }
    }

    if (Object.keys(updateData).length > 0) {
      await db.update(customers).set(updateData).where(eq(customers.id, customerId));
    }

    const [updatedCustomer] = await db
      .select(customerProfileSelect)
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Profile updated successfully",
        customer: updatedCustomer,
      },
      200
    );
  } catch (error) {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => undefined);
    }
    throw error;
  }
}
