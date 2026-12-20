"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getConnectedBranchIdsForWarehouse = getConnectedBranchIdsForWarehouse;
exports.getConnectedWarehouseIdsForBranch = getConnectedWarehouseIdsForBranch;
exports.calculateAverageCost = calculateAverageCost;
exports.recomputeLastCost = recomputeLastCost;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const helpers_1 = require("./helpers");
/**
 * Returns the connected branch IDs for a warehouse (all branches if `all_branches = true`).
 */
async function getConnectedBranchIdsForWarehouse(db, warehouseId) {
    const [wh] = await db
        .select({ all_branches: schema_1.warehouses.all_branches })
        .from(schema_1.warehouses)
        .where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, warehouseId))
        .limit(1);
    if (!wh)
        return [];
    if (wh.all_branches) {
        const allBranches = await db.select({ id: schema_1.branches.id }).from(schema_1.branches);
        return allBranches.map((b) => b.id);
    }
    const links = await db
        .select({ branch_id: schema_1.warehouseBranches.branch_id })
        .from(schema_1.warehouseBranches)
        .where((0, drizzle_orm_1.eq)(schema_1.warehouseBranches.warehouse_id, warehouseId));
    return links.map((l) => l.branch_id);
}
/**
 * Returns the connected warehouse IDs for a branch.
 */
async function getConnectedWarehouseIdsForBranch(db, branchId) {
    const [allWh, explicitLinks] = await Promise.all([
        db.select({ id: schema_1.warehouses.id }).from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.all_branches, true)),
        db
            .select({ warehouse_id: schema_1.warehouseBranches.warehouse_id })
            .from(schema_1.warehouseBranches)
            .where((0, drizzle_orm_1.eq)(schema_1.warehouseBranches.branch_id, branchId)),
    ]);
    return Array.from(new Set([...allWh.map((w) => w.id), ...explicitLinks.map((l) => l.warehouse_id)]));
}
/**
 * Calculates FIFO-style `averageCost` per Section 10:
 * - Warehouse scope: warehouse + connected branches (stock & latest purchases).
 * - Branch scope: branch + connected warehouse(s) (stock & latest purchases).
 * - Uses `coveredQty = min(totalStock, totalPurchasedQty)`.
 * - Unit cost per purchase line is `subtotal / quantity`.
 */
async function calculateAverageCost(db, params) {
    const { locationType, locationId, productId, productValueId } = params;
    const branchIds = locationType === "warehouse"
        ? await getConnectedBranchIdsForWarehouse(db, locationId)
        : [locationId];
    const warehouseIds = locationType === "warehouse"
        ? [locationId]
        : await getConnectedWarehouseIdsForBranch(db, locationId);
    const locationStockFilters = [];
    if (branchIds.length > 0)
        locationStockFilters.push((0, drizzle_orm_1.inArray)(schema_1.productStock.branch_id, branchIds));
    if (warehouseIds.length > 0) {
        locationStockFilters.push((0, drizzle_orm_1.inArray)(schema_1.productStock.warehouse_id, warehouseIds));
    }
    if (locationStockFilters.length === 0)
        return null;
    const stockRows = await db
        .select({ quantity: schema_1.productStock.quantity })
        .from(schema_1.productStock)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productStock.product_id, productId), productValueId
        ? (0, drizzle_orm_1.eq)(schema_1.productStock.product_value_id, productValueId)
        : (0, drizzle_orm_1.isNull)(schema_1.productStock.product_value_id), (0, drizzle_orm_1.or)(...locationStockFilters)));
    const totalStock = stockRows.reduce((acc, r) => acc + Math.max(0, (0, helpers_1.toNum)(r.quantity, 0)), 0);
    if (totalStock <= 0)
        return null;
    const purchaseLocationFilters = [];
    if (branchIds.length > 0)
        purchaseLocationFilters.push((0, drizzle_orm_1.inArray)(schema_1.purchases.branch_id, branchIds));
    if (warehouseIds.length > 0) {
        purchaseLocationFilters.push((0, drizzle_orm_1.inArray)(schema_1.purchases.warehouse_id, warehouseIds));
    }
    const lineRows = await db
        .select({
        quantity: schema_1.purchaseLines.quantity,
        subtotal: schema_1.purchaseLines.subtotal,
        net_cost: schema_1.purchaseLines.net_cost,
    })
        .from(schema_1.purchaseLines)
        .innerJoin(schema_1.purchases, (0, drizzle_orm_1.eq)(schema_1.purchaseLines.purchase_id, schema_1.purchases.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.purchaseLines.product_id, productId), productValueId
        ? (0, drizzle_orm_1.eq)(schema_1.purchaseLines.product_value_id, productValueId)
        : (0, drizzle_orm_1.isNull)(schema_1.purchaseLines.product_value_id), (0, drizzle_orm_1.or)(...purchaseLocationFilters)))
        .orderBy((0, drizzle_orm_1.desc)(schema_1.purchaseLines.createdAt), (0, drizzle_orm_1.desc)(schema_1.purchaseLines.id));
    if (lineRows.length === 0)
        return null;
    let remaining = totalStock;
    let coveredQty = 0;
    let totalCost = 0;
    for (const line of lineRows) {
        if (remaining <= 0)
            break;
        const qty = (0, helpers_1.toNum)(line.quantity, 0);
        if (qty <= 0)
            continue;
        const unitCost = (0, helpers_1.toNum)(line.subtotal, 0) / qty;
        const taken = Math.min(remaining, qty);
        totalCost += taken * unitCost;
        coveredQty += taken;
        remaining -= taken;
    }
    if (coveredQty <= 0)
        return null;
    return (0, helpers_1.round2)(totalCost / coveredQty);
}
/**
 * Recomputes `last_cost` at a single location from the latest remaining `purchase_line`.
 */
async function recomputeLastCost(db, params) {
    const { branchId, warehouseId, productId, productValueId } = params;
    const [latest] = await db
        .select({ net_cost: schema_1.purchaseLines.net_cost })
        .from(schema_1.purchaseLines)
        .innerJoin(schema_1.purchases, (0, drizzle_orm_1.eq)(schema_1.purchaseLines.purchase_id, schema_1.purchases.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.purchaseLines.product_id, productId), productValueId
        ? (0, drizzle_orm_1.eq)(schema_1.purchaseLines.product_value_id, productValueId)
        : (0, drizzle_orm_1.isNull)(schema_1.purchaseLines.product_value_id), branchId ? (0, drizzle_orm_1.eq)(schema_1.purchases.branch_id, branchId) : (0, drizzle_orm_1.eq)(schema_1.purchases.warehouse_id, warehouseId)))
        .orderBy((0, drizzle_orm_1.desc)(schema_1.purchaseLines.createdAt), (0, drizzle_orm_1.desc)(schema_1.purchaseLines.id))
        .limit(1);
    return latest ? (0, helpers_1.round2)((0, helpers_1.toNum)(latest.net_cost, 0)) : null;
}
