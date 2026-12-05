import { Request, Response } from "express";
import { eq } from "drizzle-orm";
import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import fs from "fs/promises";
import { customers } from "../../models/schema";
import { ConflictError, UnauthorizedError } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { generateCustomerToken } from "../../utils/auth";
import { uploadImage } from "../../services/imageService";

// 1. Customer Signup (returns JWT token usable for cart & checkout)
export async function customerSignup(req: Request, res: Response) {
  const db = req.db;
  try {
    const { name, phone, whats_app, email, password, image } = req.body as {
      name: string;
      phone: string;
      whats_app?: string | null;
      email: string;
      password: string;
      image?: string | null;
    };

    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    const trimmedWhatsApp = typeof whats_app === "string" && whats_app.trim() ? whats_app.trim() : null;
    const trimmedName = name.trim();

    const [existingEmail] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.email, trimmedEmail))
      .limit(1);

    if (existingEmail) {
      throw new ConflictError("Email already exists");
    }

    const [existingPhone] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.phone, trimmedPhone))
      .limit(1);

    if (existingPhone) {
      throw new ConflictError("Phone already exists");
    }

    let imageUrl: string | null = null;
    if (image) {
      imageUrl = await uploadImage(req, image, "uploads");
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const customerId = randomUUID();

    await db.insert(customers).values({
      id: customerId,
      name: trimmedName,
      phone: trimmedPhone,
      whats_app: trimmedWhatsApp,
      email: trimmedEmail,
      image: imageUrl,
      password: hashedPassword,
    });

    const token = generateCustomerToken({
      id: customerId,
      name: trimmedName,
      email: trimmedEmail,
      phone: trimmedPhone,
    });

    return SuccessResponse(
      res,
      {
        message: "Customer registered successfully",
        token,
        customer: {
          id: customerId,
          name: trimmedName,
          phone: trimmedPhone,
          whats_app: trimmedWhatsApp,
          email: trimmedEmail,
          image: imageUrl,
        },
      },
      201
    );
  } catch (error) {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => undefined);
    }
    throw error;
  }
}

// 2. Customer Login using email & password (returns JWT token usable for cart & checkout)
export async function customerLogin(req: Request, res: Response) {
  const db = req.db;
  const { email, password } = req.body as { email: string; password: string };

  const trimmedEmail = email.trim();

  const [customer] = await db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      email: customers.email,
      image: customers.image,
      password: customers.password,
    })
    .from(customers)
    .where(eq(customers.email, trimmedEmail))
    .limit(1);

  if (!customer) {
    throw new UnauthorizedError("Invalid email or password");
  }

  const isMatch = await bcrypt.compare(password, customer.password);
  if (!isMatch) {
    throw new UnauthorizedError("Invalid email or password");
  }

  const token = generateCustomerToken({
    id: customer.id,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
  });

  return SuccessResponse(
    res,
    {
      message: "Customer login successful",
      token,
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        image: customer.image,
      },
    },
    200
  );
}
