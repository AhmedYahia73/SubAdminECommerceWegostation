import { Request, Response } from "express";
import { eq } from "drizzle-orm";
import bcrypt from "bcrypt";
import crypto, { randomUUID } from "crypto";
import axios from "axios";
import jwt from "jsonwebtoken";
import fs from "fs/promises";
import { customers, googleAuthSettings, appleAuthSettings } from "../../models/schema";
import { BadRequest, ConflictError, ForbiddenError, UnauthorizedError } from "../../Errors";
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

  if (!customer || !customer.password || !customer.email) {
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

async function loginOrSignupOAuthCustomer(
  db: any,
  input: {
    email: string;
    name: string;
    phone?: string;
    provider: "Google" | "Apple";
  }
) {
  const normalizedEmail = input.email.trim().toLowerCase();

  const [existingCustomer] = await db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      email: customers.email,
      image: customers.image,
    })
    .from(customers)
    .where(eq(customers.email, normalizedEmail))
    .limit(1);

  // Already registered -> login
  if (existingCustomer) {
    const token = generateCustomerToken({
      id: existingCustomer.id,
      name: existingCustomer.name,
      email: existingCustomer.email,
      phone: existingCustomer.phone,
    });

    return {
      statusCode: 200 as const,
      payload: {
        message: "Customer login successful",
        token,
        customer: existingCustomer,
      },
    };
  }

  // New customer -> signup
  const trimmedPhone = input.phone?.trim();
  if (!trimmedPhone) {
    throw new BadRequest("Phone is required for new registration");
  }

  const [existingPhone] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.phone, trimmedPhone))
    .limit(1);

  if (existingPhone) {
    throw new ConflictError("Phone already exists");
  }

  const randomPassword = crypto.randomBytes(32).toString("hex");
  const hashedPassword = await bcrypt.hash(randomPassword, 10);
  const customerId = randomUUID();

  await db.insert(customers).values({
    id: customerId,
    name: input.name,
    phone: trimmedPhone,
    whats_app: null,
    email: normalizedEmail,
    image: null,
    password: hashedPassword,
  });

  const token = generateCustomerToken({
    id: customerId,
    name: input.name,
    email: normalizedEmail,
    phone: trimmedPhone,
  });

  return {
    statusCode: 201 as const,
    payload: {
      message: `Customer registered with ${input.provider} successfully`,
      token,
      customer: {
        id: customerId,
        name: input.name,
        phone: trimmedPhone,
        email: normalizedEmail,
        image: null,
      },
    },
  };
}

// 3. Customer Signup / Login with Google
export async function customerGoogleAuth(req: Request, res: Response) {
  const db = req.db;
  const { id_token, phone, name } = req.body as {
    id_token: string;
    phone?: string;
    name?: string;
  };

  const [settings] = await db.select().from(googleAuthSettings).limit(1);
  if (!settings || !settings.status) {
    throw new ForbiddenError("Google login is disabled for this store");
  }

  let googleEmail = "";
  let googleName = "";
  try {
    const response = await axios.get("https://oauth2.googleapis.com/tokeninfo", {
      params: { id_token },
      timeout: 10000,
    });

    const data = response.data;
    const isEmailVerified =
      data?.email_verified === true || data?.email_verified === "true";

    if (!data?.email || !isEmailVerified) {
      throw new UnauthorizedError("Google account email is not verified");
    }

    if (settings.client_id && data.aud !== settings.client_id) {
      throw new UnauthorizedError("Google token client ID mismatch");
    }

    googleEmail = String(data.email).trim().toLowerCase();
    googleName = typeof data.name === "string" ? data.name.trim() : "";
  } catch (err: any) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError("Invalid or expired Google token");
  }

  const resolvedName = name?.trim() || googleName || googleEmail.split("@")[0];
  const result = await loginOrSignupOAuthCustomer(db, {
    email: googleEmail,
    name: resolvedName,
    phone,
    provider: "Google",
  });

  return SuccessResponse(res, result.payload, result.statusCode);
}

// 4. Customer Signup / Login with Apple
export async function customerAppleAuth(req: Request, res: Response) {
  const db = req.db;
  const { id_token, phone, name } = req.body as {
    id_token: string;
    phone?: string;
    name?: string;
  };

  const [settings] = await db.select().from(appleAuthSettings).limit(1);
  if (!settings || !settings.status) {
    throw new ForbiddenError("Apple login is disabled for this store");
  }

  let appleEmail = "";
  try {
    const decoded = jwt.decode(id_token, { complete: true });
    const kid = decoded?.header?.kid;
    if (!kid) {
      throw new UnauthorizedError("Invalid Apple token header");
    }

    const { data } = await axios.get("https://appleid.apple.com/auth/keys", {
      timeout: 10000,
    });
    const jwk = Array.isArray(data?.keys)
      ? data.keys.find((key: any) => key.kid === kid)
      : null;

    if (!jwk) {
      throw new UnauthorizedError("Apple signing key not found");
    }

    const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
    const verified = jwt.verify(id_token, publicKey, {
      algorithms: ["RS256"],
      issuer: "https://appleid.apple.com",
      ...(settings.client_id ? { audience: settings.client_id } : {}),
    }) as jwt.JwtPayload;

    const isEmailVerified =
      verified?.email_verified === true || verified?.email_verified === "true";

    if (!verified?.email || !isEmailVerified) {
      throw new UnauthorizedError("Apple account email is not verified");
    }

    appleEmail = String(verified.email).trim().toLowerCase();
  } catch (err: any) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError("Invalid or expired Apple token");
  }

  const resolvedName = name?.trim() || appleEmail.split("@")[0];
  const result = await loginOrSignupOAuthCustomer(db, {
    email: appleEmail,
    name: resolvedName,
    phone,
    provider: "Apple",
  });

  return SuccessResponse(res, result.payload, result.statusCode);
}
