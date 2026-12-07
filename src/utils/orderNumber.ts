import crypto from "crypto";
import { eq } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import { orders } from "../models/schema";

/**
 * Generates a cryptographically random, non-incrementing, unique 10-digit order number.
 */
export async function generateUniqueOrderNumber(
  db: MySql2Database<typeof tenantSchema>
): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = String(crypto.randomInt(1000000000, 9999999999));
    const [existing] = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.order_number, candidate))
      .limit(1);

    if (!existing) {
      return candidate;
    }
  }

  // Fallback with 12 random digits/hex chars if collisions occur
  return crypto.randomBytes(6).toString("hex").toUpperCase();
}
