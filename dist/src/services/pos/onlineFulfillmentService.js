"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isOnlineWithPosEnabled = isOnlineWithPosEnabled;
exports.findNearestBranchWithStock = findNearestBranchWithStock;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const helpers_1 = require("./helpers");
function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
/**
 * Checks whether `settings.online_with_pos` is enabled.
 */
async function isOnlineWithPosEnabled(db) {
    const [row] = await db
        .select({ online_with_pos: schema_1.settings.online_with_pos })
        .from(schema_1.settings)
        .limit(1);
    return Boolean(row?.online_with_pos);
}
/**
 * Finds the nearest active branch (by Haversine distance from customer `lat`/`lng`)
 * that has sufficient quantity in `product_stock` for ALL requested items.
 * Returns `null` if no active branch can fulfill the full order.
 *
 * NOTE: When used at online checkout, shipping price calculation should use the
 * returned branch's coordinates (`lat`, `lng`) as the shipping origin.
 */
async function findNearestBranchWithStock(db, customerLat, customerLng, items) {
    if (items.length === 0)
        return null;
    const activeBranches = await db
        .select()
        .from(schema_1.branches)
        .where((0, drizzle_orm_1.eq)(schema_1.branches.status, "active"));
    if (activeBranches.length === 0)
        return null;
    const branchIds = activeBranches.map((b) => b.id);
    const productIds = Array.from(new Set(items.map((i) => i.productId)));
    const stockRows = await db
        .select()
        .from(schema_1.productStock)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(schema_1.productStock.branch_id, branchIds), (0, drizzle_orm_1.inArray)(schema_1.productStock.product_id, productIds)));
    const stockMap = new Map();
    for (const r of stockRows) {
        if (!r.branch_id)
            continue;
        const key = `${r.branch_id}|${r.product_id}|${r.product_value_id ?? ""}`;
        stockMap.set(key, (0, helpers_1.toNum)(r.quantity, 0));
    }
    const hasCoords = typeof customerLat === "number" &&
        typeof customerLng === "number" &&
        Number.isFinite(customerLat) &&
        Number.isFinite(customerLng);
    const candidates = [];
    for (const b of activeBranches) {
        const canFulfill = items.every((item) => {
            const key = `${b.id}|${item.productId}|${item.productValueId ?? ""}`;
            return (stockMap.get(key) ?? 0) >= item.quantity;
        });
        if (!canFulfill)
            continue;
        const bLat = b.lat !== null ? (0, helpers_1.toNum)(b.lat) : null;
        const bLng = b.lng !== null ? (0, helpers_1.toNum)(b.lng) : null;
        const distanceKm = hasCoords && bLat !== null && bLng !== null
            ? Math.round(haversineKm(customerLat, customerLng, bLat, bLng) * 100) / 100
            : null;
        candidates.push({
            branchId: b.id,
            branchName: b.name,
            lat: bLat,
            lng: bLng,
            distanceKm,
        });
    }
    if (candidates.length === 0)
        return null;
    candidates.sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null)
            return a.distanceKm - b.distanceKm;
        if (a.distanceKm !== null)
            return -1;
        if (b.distanceKm !== null)
            return 1;
        return 0;
    });
    return candidates[0];
}
