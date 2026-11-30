import { Request } from "express";
import { eq } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import { customers, orderCart } from "../models/schema";
import { BadRequest, ForbiddenError, NotFound } from "../Errors";

export interface CartOwner {
  isAuthenticated: boolean;
  customerId: string | null;
  uniqueKey: string | null;
}

export function extractUniqueKey(req: Request): string {
  const fromQuery = typeof req.query?.unique_key === "string" ? req.query.unique_key.trim() : "";
  if (fromQuery) return fromQuery;

  const fromBody =
    req.body && typeof req.body.unique_key === "string" ? req.body.unique_key.trim() : "";
  if (fromBody) return fromBody;

  const fromHeader =
    typeof req.headers["x-unique-key"] === "string" ? req.headers["x-unique-key"].trim() : "";
  if (fromHeader) return fromHeader;

  return "";
}

/**
 * Resolves cart/checkout ownership:
 * - Authenticated request -> customer_id = req.user.id (verified in customers table)
 * - Unauthenticated request -> unique_key is required
 */
export async function resolveCartOwner(req: Request): Promise<CartOwner> {
  const db = req.db;

  if (req.user?.id) {
    const [customer] = await db
      .select({
        id: customers.id,
        name: customers.name,
        phone: customers.phone,
      })
      .from(customers)
      .where(eq(customers.id, req.user.id))
      .limit(1);

    if (!customer) {
      throw new NotFound("Customer not found");
    }

    return {
      isAuthenticated: true,
      customerId: customer.id,
      uniqueKey: null,
    };
  }

  const uniqueKey = extractUniqueKey(req);
  if (!uniqueKey) {
    throw new BadRequest("unique_key is required when not authenticated");
  }

  return {
    isAuthenticated: false,
    customerId: null,
    uniqueKey,
  };
}

export async function findCartByOwner(
  db: MySql2Database<typeof tenantSchema>,
  owner: CartOwner
) {
  const condition = owner.isAuthenticated
    ? eq(orderCart.customer_id, owner.customerId!)
    : eq(orderCart.unique_key, owner.uniqueKey!);

  const [cart] = await db.select().from(orderCart).where(condition).limit(1);
  return cart || null;
}

export function assertCartOwnership(cart: typeof orderCart.$inferSelect, owner: CartOwner) {
  if (owner.isAuthenticated) {
    if (cart.customer_id !== owner.customerId) {
      throw new ForbiddenError("You do not have permission to modify this cart");
    }
  } else if (cart.unique_key !== owner.uniqueKey) {
    throw new ForbiddenError("Invalid unique_key for this cart");
  }
}
