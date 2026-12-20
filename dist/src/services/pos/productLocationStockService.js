"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getProductLocationStocks = getProductLocationStocks;
exports.hasActiveSerials = hasActiveSerials;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const costService_1 = require("./costService");
const helpers_1 = require("./helpers");
const variantService_1 = require("./variantService");
/**
 * Returns Section 11 `branchQuantity` and `warehouseStock` arrays for a product,
 * including every location with a `product_stock` row (even quantity 0) and resolved `productValues`.
 */
async function getProductLocationStocks(db, productId) {
    const rows = await db
        .select()
        .from(schema_1.productStock)
        .where((0, drizzle_orm_1.eq)(schema_1.productStock.product_id, productId));
    if (rows.length === 0) {
        return { branchQuantity: [], warehouseStock: [] };
    }
    const branchIds = Array.from(new Set(rows.map((r) => r.branch_id).filter(Boolean)));
    const warehouseIds = Array.from(new Set(rows.map((r) => r.warehouse_id).filter(Boolean)));
    const [branchRows, warehouseRows, { byVariantId }] = await Promise.all([
        branchIds.length > 0
            ? db.select({ id: schema_1.branches.id, name: schema_1.branches.name }).from(schema_1.branches).where((0, drizzle_orm_1.inArray)(schema_1.branches.id, branchIds))
            : Promise.resolve([]),
        warehouseIds.length > 0
            ? db.select({ id: schema_1.warehouses.id, name: schema_1.warehouses.name }).from(schema_1.warehouses).where((0, drizzle_orm_1.inArray)(schema_1.warehouses.id, warehouseIds))
            : Promise.resolve([]),
        (0, variantService_1.resolveVariantsByProductIds)(db, [productId]),
    ]);
    const branchMap = new Map(branchRows.map((b) => [b.id, b.name]));
    const whMap = new Map(warehouseRows.map((w) => [w.id, w.name]));
    const buildLocationEntry = async (locationType, locationId, locRows) => {
        const hasVariants = locRows.some((r) => r.product_value_id !== null);
        let totalStock = 0;
        let totalShowed = 0;
        let totalHide = 0;
        let avgNum = 0;
        let avgDen = 0;
        let lastNum = 0;
        let lastDen = 0;
        const pvItems = [];
        for (const r of locRows) {
            const qty = (0, helpers_1.toNum)(r.quantity, 0);
            totalStock += qty;
            if (locationType === "branch") {
                totalShowed += (0, helpers_1.toNum)(r.showed_stock, 0);
                totalHide += (0, helpers_1.toNum)(r.hide_stock, 0);
            }
            const avg = await (0, costService_1.calculateAverageCost)(db, {
                locationType,
                locationId,
                productId,
                productValueId: r.product_value_id ?? null,
            });
            const last = r.last_cost !== null ? (0, helpers_1.toNum)(r.last_cost) : null;
            if (avg !== null) {
                avgNum += qty * avg;
                avgDen += qty;
            }
            if (last !== null) {
                lastNum += qty * last;
                lastDen += qty;
            }
            if (r.product_value_id) {
                const meta = byVariantId.get(r.product_value_id);
                const item = {
                    productValueId: r.product_value_id,
                    sku: meta?.sku ?? null,
                    stock: qty,
                    attributes: meta?.attributes ?? [],
                };
                if (locationType === "branch") {
                    item.showedStock = (0, helpers_1.toNum)(r.showed_stock, 0);
                    item.hideStock = (0, helpers_1.toNum)(r.hide_stock, 0);
                }
                pvItems.push(item);
            }
        }
        const baseAvg = !hasVariants && locRows.length === 1
            ? await (0, costService_1.calculateAverageCost)(db, {
                locationType,
                locationId,
                productId,
                productValueId: null,
            })
            : avgDen > 0
                ? (0, helpers_1.round2)(avgNum / avgDen)
                : null;
        const baseLast = !hasVariants && locRows.length === 1
            ? locRows[0].last_cost !== null
                ? (0, helpers_1.toNum)(locRows[0].last_cost)
                : null
            : lastDen > 0
                ? (0, helpers_1.round2)(lastNum / lastDen)
                : null;
        if (locationType === "branch") {
            return {
                branchId: locationId,
                branchName: branchMap.get(locationId) ?? "",
                stock: (0, helpers_1.round3)(totalStock),
                showedStock: (0, helpers_1.round3)(totalShowed),
                hideStock: (0, helpers_1.round3)(totalHide),
                averageCost: baseAvg,
                lastCost: baseLast,
                productValues: pvItems,
            };
        }
        return {
            warehouseId: locationId,
            warehouseName: whMap.get(locationId) ?? "",
            stock: (0, helpers_1.round3)(totalStock),
            averageCost: baseAvg,
            lastCost: baseLast,
            productValues: pvItems,
        };
    };
    const branchQuantity = await Promise.all(branchIds.map((bid) => buildLocationEntry("branch", bid, rows.filter((r) => r.branch_id === bid))));
    const warehouseStock = await Promise.all(warehouseIds.map((wid) => buildLocationEntry("warehouse", wid, rows.filter((r) => r.warehouse_id === wid))));
    return { branchQuantity, warehouseStock };
}
/**
 * Checks whether a product still has any serial currently `in_stock`.
 */
async function hasActiveSerials(db, productId) {
    const [found] = await db
        .select({ id: schema_1.productSerials.id })
        .from(schema_1.productSerials)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productSerials.product_id, productId), (0, drizzle_orm_1.eq)(schema_1.productSerials.status, "in_stock")))
        .limit(1);
    return Boolean(found);
}
