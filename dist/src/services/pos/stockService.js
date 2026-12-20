"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getStockRow = getStockRow;
exports.syncLocationTotalStock = syncLocationTotalStock;
exports.adjustStockQuantity = adjustStockQuantity;
exports.setStockQuantity = setStockQuantity;
exports.validateSerialsInput = validateSerialsInput;
exports.addSerialsOnPurchase = addSerialsOnPurchase;
exports.assertSerialsAtLocation = assertSerialsAtLocation;
exports.moveSerials = moveSerials;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const helpers_1 = require("./helpers");
async function getStockRow(db, productId, productValueId, loc) {
    const [row] = await db
        .select()
        .from(schema_1.productStock)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productStock.product_id, productId), productValueId
        ? (0, drizzle_orm_1.eq)(schema_1.productStock.product_value_id, productValueId)
        : (0, drizzle_orm_1.isNull)(schema_1.productStock.product_value_id), loc.branchId
        ? (0, drizzle_orm_1.eq)(schema_1.productStock.branch_id, loc.branchId)
        : (0, drizzle_orm_1.eq)(schema_1.productStock.warehouse_id, loc.warehouseId)))
        .limit(1);
    return row ?? null;
}
/**
 * Recomputes denormalised `branch.stock` or `warehouse.stock` from `product_stock`.
 */
async function syncLocationTotalStock(db, loc) {
    const rows = await db
        .select({
        quantity: schema_1.productStock.quantity,
        showed_stock: schema_1.productStock.showed_stock,
        hide_stock: schema_1.productStock.hide_stock,
    })
        .from(schema_1.productStock)
        .where(loc.branchId
        ? (0, drizzle_orm_1.eq)(schema_1.productStock.branch_id, loc.branchId)
        : (0, drizzle_orm_1.eq)(schema_1.productStock.warehouse_id, loc.warehouseId));
    const totalQty = (0, helpers_1.round3)(rows.reduce((sum, r) => sum + (0, helpers_1.toNum)(r.quantity, 0), 0));
    if (loc.branchId) {
        await db
            .update(schema_1.branches)
            .set({ stock: (0, helpers_1.toDecimalStr)(totalQty, 3) })
            .where((0, drizzle_orm_1.eq)(schema_1.branches.id, loc.branchId));
    }
    else if (loc.warehouseId) {
        await db
            .update(schema_1.warehouses)
            .set({ stock: (0, helpers_1.toDecimalStr)(totalQty, 3) })
            .where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, loc.warehouseId));
    }
}
/**
 * Adjusts `product_stock.quantity` by `delta` (positive or negative).
 * Throws 409 Conflict if resulting quantity would go below 0.
 */
async function adjustStockQuantity(db, params) {
    const { productId, productValueId, branchId, warehouseId, delta, lastCost } = params;
    const loc = { branchId, warehouseId };
    const existing = await getStockRow(db, productId, productValueId, loc);
    const currentQty = existing ? (0, helpers_1.toNum)(existing.quantity, 0) : 0;
    const newQty = (0, helpers_1.round3)(currentQty + delta);
    if (newQty < 0) {
        throw new Errors_1.ConflictError("Insufficient stock at the selected location");
    }
    let rowId;
    if (existing) {
        const updatePayload = {
            quantity: (0, helpers_1.toDecimalStr)(newQty, 3),
        };
        if (lastCost !== undefined) {
            updatePayload.last_cost = lastCost === null ? null : (0, helpers_1.toDecimalStr)(lastCost, 2);
        }
        await db.update(schema_1.productStock).set(updatePayload).where((0, drizzle_orm_1.eq)(schema_1.productStock.id, existing.id));
        rowId = existing.id;
    }
    else {
        await db.insert(schema_1.productStock).values({
            product_id: productId,
            product_value_id: productValueId,
            branch_id: branchId,
            warehouse_id: warehouseId,
            quantity: (0, helpers_1.toDecimalStr)(newQty, 3),
            showed_stock: branchId ? "0.000" : null,
            hide_stock: branchId ? "0.000" : null,
            last_cost: lastCost !== undefined && lastCost !== null ? (0, helpers_1.toDecimalStr)(lastCost, 2) : null,
        });
        const created = await getStockRow(db, productId, productValueId, loc);
        rowId = created.id;
    }
    await syncLocationTotalStock(db, loc);
    return { rowId, newQty };
}
/**
 * Sets `product_stock.quantity` directly (used by stocking `edit`).
 */
async function setStockQuantity(db, params) {
    const { productId, productValueId, branchId, warehouseId, quantity } = params;
    if (quantity < 0) {
        throw new Errors_1.BadRequest("Stock quantity cannot be negative");
    }
    const loc = { branchId, warehouseId };
    const existing = await getStockRow(db, productId, productValueId, loc);
    if (existing) {
        await db
            .update(schema_1.productStock)
            .set({ quantity: (0, helpers_1.toDecimalStr)(quantity, 3) })
            .where((0, drizzle_orm_1.eq)(schema_1.productStock.id, existing.id));
    }
    else {
        await db.insert(schema_1.productStock).values({
            product_id: productId,
            product_value_id: productValueId,
            branch_id: branchId,
            warehouse_id: warehouseId,
            quantity: (0, helpers_1.toDecimalStr)(quantity, 3),
            showed_stock: branchId ? "0.000" : null,
            hide_stock: branchId ? "0.000" : null,
        });
    }
    await syncLocationTotalStock(db, loc);
}
/**
 * Validates `serials` array rules for a document line.
 */
function validateSerialsInput(hasSerial, quantity, serialsInput) {
    const list = Array.isArray(serialsInput) ? serialsInput.map((s) => String(s).trim()) : [];
    if (!hasSerial) {
        if (list.length > 0) {
            throw new Errors_1.BadRequest("Serials must not be provided for products without hasSerial");
        }
        return [];
    }
    if (!Number.isInteger(quantity)) {
        throw new Errors_1.BadRequest("Quantity must be a whole number for serial products");
    }
    if (list.length !== quantity) {
        throw new Errors_1.BadRequest("The number of serials must equal quantity");
    }
    if (list.some((s) => !s)) {
        throw new Errors_1.BadRequest("Serial numbers cannot be empty");
    }
    if (new Set(list).size !== list.length) {
        throw new Errors_1.BadRequest("Duplicate serial numbers are not allowed in the same line");
    }
    return list;
}
async function addSerialsOnPurchase(db, params) {
    if (params.serials.length === 0)
        return;
    const existingRows = await db
        .select()
        .from(schema_1.productSerials)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productSerials.product_id, params.productId), (0, drizzle_orm_1.inArray)(schema_1.productSerials.serial, params.serials)));
    const existingMap = new Map(existingRows.map((r) => [r.serial, r]));
    for (const s of params.serials) {
        const found = existingMap.get(s);
        if (found) {
            if (found.status === "in_stock") {
                throw new Errors_1.ConflictError(`Serial "${s}" is already in stock`);
            }
            await db
                .update(schema_1.productSerials)
                .set({
                product_value_id: params.productValueId,
                branch_id: params.branchId,
                warehouse_id: params.warehouseId,
                status: "in_stock",
                purchase_line_id: params.purchaseLineId,
            })
                .where((0, drizzle_orm_1.eq)(schema_1.productSerials.id, found.id));
        }
        else {
            await db.insert(schema_1.productSerials).values({
                product_id: params.productId,
                product_value_id: params.productValueId,
                serial: s,
                branch_id: params.branchId,
                warehouse_id: params.warehouseId,
                status: "in_stock",
                purchase_line_id: params.purchaseLineId,
            });
        }
    }
}
async function assertSerialsAtLocation(db, params) {
    if (params.serials.length === 0)
        return;
    const rows = await db
        .select()
        .from(schema_1.productSerials)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productSerials.product_id, params.productId), (0, drizzle_orm_1.inArray)(schema_1.productSerials.serial, params.serials)));
    const bySerial = new Map(rows.map((r) => [r.serial, r]));
    for (const s of params.serials) {
        const row = bySerial.get(s);
        const sameLoc = params.branchId
            ? row?.branch_id === params.branchId
            : row?.warehouse_id === params.warehouseId;
        const sameVariant = (row?.product_value_id ?? null) === (params.productValueId ?? null);
        if (!row || row.status !== "in_stock" || !sameLoc || !sameVariant) {
            throw new Errors_1.ConflictError(`Serial "${s}" is not currently in stock at this location`);
        }
    }
}
async function moveSerials(db, params) {
    if (params.serials.length === 0)
        return;
    await db
        .update(schema_1.productSerials)
        .set({
        branch_id: params.toBranchId,
        warehouse_id: params.toWarehouseId,
        status: params.status ?? "in_stock",
    })
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productSerials.product_id, params.productId), (0, drizzle_orm_1.inArray)(schema_1.productSerials.serial, params.serials)));
}
