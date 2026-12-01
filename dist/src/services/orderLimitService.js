"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeUpgradeFlag = computeUpgradeFlag;
exports.computeBlockedToUpgrade = computeBlockedToUpgrade;
exports.getTenantUpgradeStatus = getTenantUpgradeStatus;
exports.checkAndNotifyOrderLimit = checkAndNotifyOrderLimit;
exports.recordTenantCheckoutOrder = recordTenantCheckoutOrder;
exports.incrementUserOrdersAndNotify = incrementUserOrdersAndNotify;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const centralDb_1 = require("../models/centralDb");
const users_1 = require("../models/central/users");
const orders_1 = require("../models/central/orders");
const settings_1 = require("../models/central/settings");
const sendEmails_1 = require("../utils/sendEmails");
/**
 * Returns true if the tenant has reached or exceeded their package order limit (`orders >= orders_to`).
 * Unlimited (`orders_to === null`) or non-positive limits return false.
 */
function computeUpgradeFlag(orders, ordersTo) {
    if (ordersTo === null || ordersTo === undefined || ordersTo <= 0) {
        return false;
    }
    return (orders ?? 0) >= ordersTo;
}
/**
 * Returns true if `date_blocked` is set and `date_blocked + permission_days < now`.
 * When `date_blocked` is null/empty, returns false.
 */
function computeBlockedToUpgrade(dateBlocked, permissionDays, now = new Date()) {
    if (!dateBlocked) {
        return false;
    }
    const dateBlockedStr = typeof dateBlocked === "string"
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
async function getTenantUpgradeStatus(tenant) {
    const upgrade = computeUpgradeFlag(tenant.orders, tenant.orders_to);
    if (!tenant.date_blocked) {
        return { upgrade, blocked_to_upgrade: false };
    }
    const [settingsRow] = await centralDb_1.centralDb
        .select({ perimission_days: settings_1.settings.perimission_days })
        .from(settings_1.settings)
        .limit(1);
    const permissionDays = settingsRow?.perimission_days ?? 0;
    const blocked_to_upgrade = computeBlockedToUpgrade(tenant.date_blocked, permissionDays);
    return { upgrade, blocked_to_upgrade };
}
async function claimAndSendUpgradeEmail(user) {
    if (user.orders_to === null ||
        user.orders_to <= 0 ||
        user.orders !== user.orders_to ||
        user.upgrade_notified) {
        return false;
    }
    const [claimResult] = await centralDb_1.centralDb
        .update(users_1.users)
        .set({ upgrade_notified: true })
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(users_1.users.id, user.id), (0, drizzle_orm_1.eq)(users_1.users.orders, user.orders_to), (0, drizzle_orm_1.eq)(users_1.users.upgrade_notified, false)));
    if (!claimResult?.affectedRows) {
        return false;
    }
    try {
        await (0, sendEmails_1.sendPackageUpgradeEmail)({
            to: user.email,
            userName: user.name,
            subdomain: user.subdomain,
            orders: user.orders,
            ordersTo: user.orders_to,
        });
        return true;
    }
    catch (error) {
        await centralDb_1.centralDb
            .update(users_1.users)
            .set({ upgrade_notified: false })
            .where((0, drizzle_orm_1.eq)(users_1.users.id, user.id));
        console.error(`[OrderLimit] Failed sending upgrade email to ${user.email}:`, error?.message || error);
        return false;
    }
}
/**
 * Checks whether a tenant user has reached their package order limit (`users.orders == users.orders_to`)
 * and sends a one-time Arabic upgrade email to `users.email`.
 */
async function checkAndNotifyOrderLimit(userId) {
    const [user] = await centralDb_1.centralDb
        .select({
        id: users_1.users.id,
        name: users_1.users.name,
        email: users_1.users.email,
        subdomain: users_1.users.subdomain,
        orders: users_1.users.orders,
        orders_to: users_1.users.orders_to,
        date_blocked: users_1.users.date_blocked,
        upgrade_notified: users_1.users.upgrade_notified,
    })
        .from(users_1.users)
        .where((0, drizzle_orm_1.eq)(users_1.users.id, userId))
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
async function recordTenantCheckoutOrder(userId) {
    await centralDb_1.centralDb.insert(orders_1.orders).values({
        id: (0, crypto_1.randomUUID)(),
        user_id: userId,
        total: "1.00",
    });
    await centralDb_1.centralDb
        .update(users_1.users)
        .set({ orders: (0, drizzle_orm_1.sql) `${users_1.users.orders} + 1` })
        .where((0, drizzle_orm_1.eq)(users_1.users.id, userId));
    const [user] = await centralDb_1.centralDb
        .select({
        id: users_1.users.id,
        name: users_1.users.name,
        email: users_1.users.email,
        subdomain: users_1.users.subdomain,
        orders: users_1.users.orders,
        orders_to: users_1.users.orders_to,
        date_blocked: users_1.users.date_blocked,
        upgrade_notified: users_1.users.upgrade_notified,
    })
        .from(users_1.users)
        .where((0, drizzle_orm_1.eq)(users_1.users.id, userId))
        .limit(1);
    if (!user) {
        return;
    }
    if (user.orders_to !== null &&
        user.orders_to > 0 &&
        (user.orders === user.orders_to || (user.orders > user.orders_to && !user.date_blocked))) {
        const todayStr = new Date().toISOString().split("T")[0];
        await centralDb_1.centralDb
            .update(users_1.users)
            .set({ date_blocked: todayStr })
            .where((0, drizzle_orm_1.eq)(users_1.users.id, user.id));
    }
    await claimAndSendUpgradeEmail(user);
}
/**
 * Atomically increments `users.orders` by 1 and immediately notifies if `orders == orders_to`.
 */
async function incrementUserOrdersAndNotify(userId) {
    await centralDb_1.centralDb
        .update(users_1.users)
        .set({ orders: (0, drizzle_orm_1.sql) `${users_1.users.orders} + 1` })
        .where((0, drizzle_orm_1.eq)(users_1.users.id, userId));
    await checkAndNotifyOrderLimit(userId);
}
