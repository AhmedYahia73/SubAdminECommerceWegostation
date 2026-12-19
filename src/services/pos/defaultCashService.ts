import { eq } from "drizzle-orm";
import type { Request } from "express";
import { financialAccounts } from "../../models/schema";

/**
 * Finds the tenant's protected default Cash account (`is_default = true`),
 * creating it on the fly if somehow missing.
 */
export async function ensureAndGetDefaultCashAccount(db: Request["db"]) {
  const [found] = await db
    .select()
    .from(financialAccounts)
    .where(eq(financialAccounts.is_default, true))
    .limit(1);

  if (found) return found;

  await db.insert(financialAccounts).values({
    name: "Cash",
    name_ar: "نقدي",
    start_cash: "0.00",
    balance: "0.00",
    icon: null,
    is_default: true,
    status: "active",
  });

  const [created] = await db
    .select()
    .from(financialAccounts)
    .where(eq(financialAccounts.is_default, true))
    .limit(1);

  return created;
}
