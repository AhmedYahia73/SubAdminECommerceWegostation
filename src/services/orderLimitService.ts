import { and, eq, sql } from "drizzle-orm";
import { centralDb } from "../models/tenantDb";
import { users } from "../models/central/users";
import { sendPackageUpgradeEmail } from "../utils/sendEmails";

/**
 * Checks whether a tenant user has reached their package order limit (`users.orders == users.orders_to`)
 * and sends a one-time Arabic upgrade email to `users.email`.
 */
export async function checkAndNotifyOrderLimit(userId: string): Promise<boolean> {
  const [user] = await centralDb
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      subdomain: users.subdomain,
      orders: users.orders,
      orders_to: users.orders_to,
      upgrade_notified: users.upgrade_notified,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (
    !user ||
    user.orders_to === null ||
    user.orders_to <= 0 ||
    user.orders !== user.orders_to ||
    user.upgrade_notified
  ) {
    return false;
  }

  const [claimResult]: any = await centralDb
    .update(users)
    .set({ upgrade_notified: true })
    .where(
      and(
        eq(users.id, user.id),
        eq(users.orders, user.orders_to),
        eq(users.upgrade_notified, false)
      )
    );

  if (!claimResult?.affectedRows) {
    return false;
  }

  try {
    await sendPackageUpgradeEmail({
      to: user.email,
      userName: user.name,
      subdomain: user.subdomain,
      orders: user.orders,
      ordersTo: user.orders_to,
    });
    return true;
  } catch (error: any) {
    await centralDb
      .update(users)
      .set({ upgrade_notified: false })
      .where(eq(users.id, user.id));
    console.error(`[OrderLimit] Failed sending upgrade email to ${user.email}:`, error?.message || error);
    return false;
  }
}

/**
 * Atomically increments `users.orders` by 1 and immediately notifies if `orders == orders_to`.
 */
export async function incrementUserOrdersAndNotify(userId: string): Promise<void> {
  await centralDb
    .update(users)
    .set({ orders: sql`${users.orders} + 1` })
    .where(eq(users.id, userId));

  await checkAndNotifyOrderLimit(userId);
}
