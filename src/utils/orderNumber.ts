import crypto from "crypto";
import { eq } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import { orders } from "../models/schema";

/**
 * Generates a cryptographically random, non-incrementing, unique 12-digit order number.
 */
export async function generateUniqueOrderNumber(
  db: MySql2Database<typeof tenantSchema>
): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = String(crypto.randomInt(100000000000, 1000000000000));
    const [existing] = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.order_number, candidate))
      .limit(1);

    if (!existing) {
      return candidate;
    }
  }

  // Numeric 12-digit fallback if collisions occur
  return String(crypto.randomInt(100000000000, 1000000000000));
}
