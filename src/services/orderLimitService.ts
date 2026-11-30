import { randomUUID } from "crypto";
import { and, eq, sql } from "drizzle-orm";
import { centralDb } from "../models/centralDb";
import { users } from "../models/central/users";
import { orders as centralOrders } from "../models/central/orders";
import { settings } from "../models/central/settings";
import { sendPackageUpgradeEmail } from "../utils/sendEmails";

export interface TenantUpgradeStatus {
  upgrade: boolean;
  blocked_to_upgrade: boolean;
}

/**
 * Returns true if the tenant has reached or exceeded their package order limit (`orders >= orders_to`).
 * Unlimited (`orders_to === null`) or non-positive limits return false.
 */
export function computeUpgradeFlag(
  orders: number | null | undefined,
  ordersTo: number | null | undefined
): boolean {
  if (ordersTo === null || ordersTo === undefined || ordersTo <= 0) {
    return false;
  }
  return (orders ?? 0) >= ordersTo;
}

/**
 * Returns true if `date_blocked` is set and `date_blocked + permission_days < now`.
 * When `date_blocked` is null/empty, returns false.
 */
export function computeBlockedToUpgrade(
  dateBlocked: string | Date | null | undefined,
  permissionDays: number | null | undefined,
  now: Date = new Date()
): boolean {
  if (!dateBlocked) {
    return false;
  }

  const dateBlockedStr =
    typeof dateBlocked === "string"
      ? dateBlocked.slice(0, 10)
      : dateBlocked.toISOString().slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateBlockedStr)) {
    return false;
  }

  const days = Number(permissionDays ?? 0);
  const safeDays = Number.isFinite(days) && days > 0 ? days : 0;

  const deadline = new Date(`${dateBlockedStr}T00:00:00.000Z`);
  deadline.setUTCDate(deadline.getUTCDate() + safeDays);

  return deadline.getTime() < now.getTime();
}

/**
 * Computes `upgrade` and `blocked_to_upgrade` for a central tenant user record.
 */
export async function getTenantUpgradeStatus(tenant: {
  orders: number | null | undefined;
  orders_to: number | null | undefined;
  date_blocked: string | Date | null | undefined;
}): Promise<TenantUpgradeStatus> {
  const upgrade = computeUpgradeFlag(tenant.orders, tenant.orders_to);

  if (!tenant.date_blocked) {
    return { upgrade, blocked_to_upgrade: false };
  }

  const [settingsRow] = await centralDb
    .select({ perimission_days: settings.perimission_days })
    .from(settings)
    .limit(1);

  const permissionDays = settingsRow?.perimission_days ?? 0;
  const blocked_to_upgrade = computeBlockedToUpgrade(tenant.date_blocked, permissionDays);

  return { upgrade, blocked_to_upgrade };
}

type OrderLimitUserRow = {
  id: string;
  name: string;
  email: string;
  subdomain: string;
  orders: number;
  orders_to: number | null;
  date_blocked: string | null;
  upgrade_notified: boolean;
};

async function claimAndSendUpgradeEmail(user: OrderLimitUserRow): Promise<boolean> {
  if (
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
      date_blocked: users.date_blocked,
      upgrade_notified: users.upgrade_notified,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) {
    return false;
  }

  return claimAndSendUpgradeEmail(user);
}

/**
 * Records a tenant storefront checkout in the central database:
 * 1. Creates a central `orders` record with `user_id` and `total = 1`
 * 2. Increments `users.orders` by 1
 * 3. Sets `users.date_blocked = today` if `users.orders == users.orders_to`
 * 4. Sends the upgrade notification email if limit was reached
 */
export async function recordTenantCheckoutOrder(userId: string): Promise<void> {
  await centralDb.insert(centralOrders).values({
    id: randomUUID(),
    user_id: userId,
    total: "1.00",
  });

  await centralDb
    .update(users)
    .set({ orders: sql`${users.orders} + 1` })
    .where(eq(users.id, userId));

  const [user] = await centralDb
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      subdomain: users.subdomain,
      orders: users.orders,
      orders_to: users.orders_to,
      date_blocked: users.date_blocked,
      upgrade_notified: users.upgrade_notified,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) {
    return;
  }

  if (
    user.orders_to !== null &&
    user.orders_to > 0 &&
    (user.orders === user.orders_to || (user.orders > user.orders_to && !user.date_blocked))
  ) {
    const todayStr = new Date().toISOString().split("T")[0];
    await centralDb
      .update(users)
      .set({ date_blocked: todayStr })
      .where(eq(users.id, user.id));
  }

  await claimAndSendUpgradeEmail(user);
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
