"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listWastedProducts = listWastedProducts;
exports.getWastedProductById = getWastedProductById;
exports.createWastedProduct = createWastedProduct;
exports.updateWastedProduct = updateWastedProduct;
exports.deleteWastedProduct = deleteWastedProduct;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const costService_1 = require("../../services/pos/costService");
const helpers_1 = require("../../services/pos/helpers");
const ledgerService_1 = require("../../services/pos/ledgerService");
const movementService_1 = require("../../services/pos/movementService");
const stockService_1 = require("../../services/pos/stockService");
const variantService_1 = require("../../services/pos/variantService");
async function formatWaste(db, row) {
    const [{ byVariantId }, [prod]] = await Promise.all([
        (0, variantService_1.resolveVariantsByProductIds)(db, [row.product_id]),
        db.select({ id: schema_1.products.id, name: schema_1.products.name }).from(schema_1.products).where((0, drizzle_orm_1.eq)(schema_1.products.id, row.product_id)).limit(1),
    ]);
    return {
        id: row.id,
        productId: row.product_id,
        productName: prod ? (0, helpers_1.extractLocalizedName)(prod.name).name : "",
        productValueId: row.product_value_id ?? null,
        attributes: row.product_value_id ? (byVariantId.get(row.product_value_id)?.attributes ?? []) : [],
        quantity: (0, helpers_1.toNum)(row.quantity, 0),
        serials: (0, helpers_1.parseJsonArray)(row.serials),
        branchId: row.branch_id ?? null,
        warehouseId: row.warehouse_id ?? null,
        note: row.note ?? null,
        unitCost: row.unit_cost !== null ? (0, helpers_1.toNum)(row.unit_cost) : null,
        stockingId: row.stocking_id ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function listWastedProducts(req, res) {
    const db = req.db;
    const { page, limit, offset } = (0, helpers_1.getListPagination)(req);
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.dateFrom, req.query.dateTo);
    const conditions = [];
    if (req.query.branchId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.wastedProducts.branch_id, String(req.query.branchId)));
    if (req.query.warehouseId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.wastedProducts.warehouse_id, String(req.query.warehouseId)));
    if (req.query.productId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.wastedProducts.product_id, String(req.query.productId)));
    if (start)
        conditions.push((0, drizzle_orm_1.gte)(schema_1.wastedProducts.createdAt, start));
    if (end)
        conditions.push((0, drizzle_orm_1.lte)(schema_1.wastedProducts.createdAt, end));
    const whereClause = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.wastedProducts)
        .where(whereClause);
    const rows = await db
        .select()
        .from(schema_1.wastedProducts)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.wastedProducts.createdAt))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map((r) => formatWaste(db, r)));
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total: Number(countRow?.total || 0) }, 200);
}
async function getWastedProductById(req, res) {
    const [row] = await req.db
        .select()
        .from(schema_1.wastedProducts)
        .where((0, drizzle_orm_1.eq)(schema_1.wastedProducts.id, req.params.id))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Waste record not found");
    return (0, response_1.SuccessResponse)(res, await formatWaste(req.db, row), 200);
}
async function createWastedProduct(req, res) {
    const db = req.db;
    const loc = (0, helpers_1.extractSingleLocation)(req.body.branchId, req.body.warehouseId);
    if (!loc)
        throw new Errors_1.BadRequest("Exactly one of branchId and warehouseId is required");
    const [prod] = await db
        .select()
        .from(schema_1.products)
        .where((0, drizzle_orm_1.eq)(schema_1.products.id, req.body.productId))
        .limit(1);
    if (!prod)
        throw new Errors_1.BadRequest("Product not found");
    const pvId = await (0, variantService_1.validateProductVariant)(db, prod.id, req.body.productValueId ?? null);
    const qty = (0, helpers_1.round3)((0, helpers_1.toNum)(req.body.quantity, 0));
    const serials = (0, stockService_1.validateSerialsInput)(Boolean(prod.has_serial), qty, req.body.serials);
    if (serials.length > 0) {
        await (0, stockService_1.assertSerialsAtLocation)(db, {
            productId: prod.id,
            productValueId: pvId,
            branchId: loc.branchId,
            warehouseId: loc.warehouseId,
            serials,
        });
    }
    const created = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const avgCost = (await (0, costService_1.calculateAverageCost)(tx, {
            locationType: loc.type,
            locationId: loc.id,
            productId: prod.id,
            productValueId: pvId,
        })) ?? 0;
        await (0, stockService_1.adjustStockQuantity)(tx, {
            productId: prod.id,
            productValueId: pvId,
            branchId: loc.branchId,
            warehouseId: loc.warehouseId,
            delta: -qty,
        });
        if (serials.length > 0) {
            await (0, stockService_1.moveSerials)(tx, {
                productId: prod.id,
                serials,
                toBranchId: null,
                toWarehouseId: null,
                status: "wasted",
            });
        }
        const id = (0, crypto_1.randomUUID)();
        await tx.insert(schema_1.wastedProducts).values({
            id,
            product_id: prod.id,
            product_value_id: pvId,
            quantity: (0, helpers_1.toDecimalStr)(qty, 3),
            serials,
            branch_id: loc.branchId,
            warehouse_id: loc.warehouseId,
            note: req.body.note ?? null,
            unit_cost: (0, helpers_1.toDecimalStr)(avgCost, 2),
            stocking_id: null,
        });
        const total = (0, helpers_1.round2)(qty * avgCost);
        await (0, ledgerService_1.writeLedgerEntry)(tx, {
            transactionType: "waste",
            actionType: "credit",
            amount: total,
            reference: id,
            productId: prod.id,
            productName: (0, helpers_1.extractLocalizedName)(prod.name).name,
            sourceType: "waste",
            sourceId: id,
        });
        await (0, movementService_1.writeStockMovement)(tx, {
            productId: prod.id,
            productValueId: pvId,
            type: "waste",
            direction: "out",
            quantity: qty,
            unitPrice: avgCost,
            total,
            reference: id,
            branchId: loc.branchId,
            warehouseId: loc.warehouseId,
            note: req.body.note ?? null,
            serials,
            sourceType: "waste",
            sourceId: id,
        });
        const [row] = await tx
            .select()
            .from(schema_1.wastedProducts)
            .where((0, drizzle_orm_1.eq)(schema_1.wastedProducts.id, id))
            .limit(1);
        return row;
    });
    return (0, response_1.SuccessResponse)(res, await formatWaste(db, created), 201);
}
async function updateWastedProduct(req, res) {
    const db = req.db;
    const { id } = req.params;
    const updated = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const [existing] = await tx
            .select()
            .from(schema_1.wastedProducts)
            .where((0, drizzle_orm_1.eq)(schema_1.wastedProducts.id, id))
            .limit(1);
        if (!existing)
            throw new Errors_1.NotFound("Waste record not found");
        if (existing.stocking_id) {
            if ((req.body.productId && req.body.productId !== existing.product_id) ||
                (req.body.branchId !== undefined && req.body.branchId !== existing.branch_id) ||
                (req.body.warehouseId !== undefined && req.body.warehouseId !== existing.warehouse_id)) {
                throw new Errors_1.BadRequest("Cannot change product or location on a stocking waste record");
            }
        }
        // Restore old stock & serials
        await (0, stockService_1.adjustStockQuantity)(tx, {
            productId: existing.product_id,
            productValueId: existing.product_value_id ?? null,
            branchId: existing.branch_id ?? null,
            warehouseId: existing.warehouse_id ?? null,
            delta: (0, helpers_1.toNum)(existing.quantity, 0),
        });
        const oldSerials = (0, helpers_1.parseJsonArray)(existing.serials);
        if (oldSerials.length > 0) {
            await (0, stockService_1.moveSerials)(tx, {
                productId: existing.product_id,
                serials: oldSerials,
                toBranchId: existing.branch_id ?? null,
                toWarehouseId: existing.warehouse_id ?? null,
                status: "in_stock",
            });
        }
        const nextBranch = req.body.branchId !== undefined ? req.body.branchId : existing.branch_id;
        const nextWarehouse = req.body.warehouseId !== undefined ? req.body.warehouseId : existing.warehouse_id;
        const loc = (0, helpers_1.extractSingleLocation)(nextBranch, nextWarehouse);
        if (!loc)
            throw new Errors_1.BadRequest("Exactly one of branchId and warehouseId is required");
        const nextProdId = req.body.productId ?? existing.product_id;
        const [prod] = await tx.select().from(schema_1.products).where((0, drizzle_orm_1.eq)(schema_1.products.id, nextProdId)).limit(1);
        if (!prod)
            throw new Errors_1.BadRequest("Product not found");
        const pvId = await (0, variantService_1.validateProductVariant)(tx, prod.id, req.body.productValueId !== undefined ? req.body.productValueId : existing.product_value_id);
        const nextQty = req.body.quantity !== undefined ? (0, helpers_1.round3)((0, helpers_1.toNum)(req.body.quantity, 0)) : (0, helpers_1.toNum)(existing.quantity, 0);
        const nextSerials = (0, stockService_1.validateSerialsInput)(Boolean(prod.has_serial), nextQty, req.body.serials !== undefined ? req.body.serials : oldSerials);
        if (nextSerials.length > 0) {
            await (0, stockService_1.assertSerialsAtLocation)(tx, {
                productId: prod.id,
                productValueId: pvId,
                branchId: loc.branchId,
                warehouseId: loc.warehouseId,
                serials: nextSerials,
            });
        }
        const avgCost = (await (0, costService_1.calculateAverageCost)(tx, {
            locationType: loc.type,
            locationId: loc.id,
            productId: prod.id,
            productValueId: pvId,
        })) ?? 0;
        await (0, stockService_1.adjustStockQuantity)(tx, {
            productId: prod.id,
            productValueId: pvId,
            branchId: loc.branchId,
            warehouseId: loc.warehouseId,
            delta: -nextQty,
        });
        if (nextSerials.length > 0) {
            await (0, stockService_1.moveSerials)(tx, {
                productId: prod.id,
                serials: nextSerials,
                toBranchId: null,
                toWarehouseId: null,
                status: "wasted",
            });
        }
        const nextNote = req.body.note !== undefined ? req.body.note : existing.note;
        await tx
            .update(schema_1.wastedProducts)
            .set({
            product_id: prod.id,
            product_value_id: pvId,
            quantity: (0, helpers_1.toDecimalStr)(nextQty, 3),
            serials: nextSerials,
            branch_id: loc.branchId,
            warehouse_id: loc.warehouseId,
            note: nextNote,
            unit_cost: (0, helpers_1.toDecimalStr)(avgCost, 2),
        })
            .where((0, drizzle_orm_1.eq)(schema_1.wastedProducts.id, id));
        const total = (0, helpers_1.round2)(nextQty * avgCost);
        await (0, ledgerService_1.deleteLedgerEntriesBySource)(tx, "waste", id);
        await (0, movementService_1.deleteStockMovementsBySource)(tx, "waste", id);
        await (0, ledgerService_1.writeLedgerEntry)(tx, {
            transactionType: "waste",
            actionType: "credit",
            amount: total,
            reference: id,
            productId: prod.id,
            productName: (0, helpers_1.extractLocalizedName)(prod.name).name,
            sourceType: "waste",
            sourceId: id,
        });
        await (0, movementService_1.writeStockMovement)(tx, {
            productId: prod.id,
            productValueId: pvId,
            type: "waste",
            direction: "out",
            quantity: nextQty,
            unitPrice: avgCost,
            total,
            reference: id,
            branchId: loc.branchId,
            warehouseId: loc.warehouseId,
            note: nextNote,
            serials: nextSerials,
            sourceType: "waste",
            sourceId: id,
        });
        const [row] = await tx
            .select()
            .from(schema_1.wastedProducts)
            .where((0, drizzle_orm_1.eq)(schema_1.wastedProducts.id, id))
            .limit(1);
        return row;
    });
    return (0, response_1.SuccessResponse)(res, await formatWaste(db, updated), 200);
}
async function deleteWastedProduct(req, res) {
    const db = req.db;
    const { id } = req.params;
    await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const [existing] = await tx
            .select()
            .from(schema_1.wastedProducts)
            .where((0, drizzle_orm_1.eq)(schema_1.wastedProducts.id, id))
            .limit(1);
        if (!existing)
            throw new Errors_1.NotFound("Waste record not found");
        await (0, stockService_1.adjustStockQuantity)(tx, {
            productId: existing.product_id,
            productValueId: existing.product_value_id ?? null,
            branchId: existing.branch_id ?? null,
            warehouseId: existing.warehouse_id ?? null,
            delta: (0, helpers_1.toNum)(existing.quantity, 0),
        });
        const serials = (0, helpers_1.parseJsonArray)(existing.serials);
        if (serials.length > 0) {
            await (0, stockService_1.moveSerials)(tx, {
                productId: existing.product_id,
                serials,
                toBranchId: existing.branch_id ?? null,
                toWarehouseId: existing.warehouse_id ?? null,
                status: "in_stock",
            });
        }
        await (0, ledgerService_1.deleteLedgerEntriesBySource)(tx, "waste", id);
        await (0, movementService_1.deleteStockMovementsBySource)(tx, "waste", id);
        await tx.delete(schema_1.wastedProducts).where((0, drizzle_orm_1.eq)(schema_1.wastedProducts.id, id));
    });
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
