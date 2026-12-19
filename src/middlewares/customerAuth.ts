import { Request, Response, NextFunction } from "express";
import { eq } from "drizzle-orm";
import { UnauthorizedError } from "../Errors";
import { verifyToken } from "../utils/auth";
import { customers } from "../models/schema";

/**
 * Authentication middleware for storefront customers.
 * Verifies JWT Bearer token (or cookie token) and ensures the customer exists in the tenant's `customer` table.
 */
export const customerAuth = async (req: Request, _res: Response, next: NextFunction) => {
  try {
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

    if (!req.db) {
      throw new UnauthorizedError("Tenant database connection not initialized");
    }

    const [customer] = await req.db
      .select({
        id: customers.id,
        name: customers.name,
        email: customers.email,
        phone: customers.phone,
      })
      .from(customers)
      .where(eq(customers.id, decoded.id))
      .limit(1);

    if (!customer) {
      throw new UnauthorizedError("Access denied: Customer account not found");
    }

    req.user = {
      id: customer.id,
      name: customer.name,
      email: customer.email ?? undefined,
      phone: customer.phone,
      role: "customer",
    };

    return next();
  } catch (error) {
    next(error);
  }
};
