"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTransfer = createTransfer;
exports.listTransfers = listTransfers;
exports.getTransferById = getTransferById;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const costService_1 = require("../../services/pos/costService");
const helpers_1 = require("../../services/pos/helpers");
const movementService_1 = require("../../services/pos/movementService");
const stockService_1 = require("../../services/pos/stockService");
const variantService_1 = require("../../services/pos/variantService");
async function assertConnected(db, warehouseId, branchId) {
    const [wh] = await db.select().from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, warehouseId)).limit(1);
    if (!wh)
        throw new Errors_1.BadRequest("Warehouse not found");
    if (wh.all_branches)
        return;
    const [link] = await db
        .select({ id: schema_1.warehouseBranches.id })
        .from(schema_1.warehouseBranches)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.warehouseBranches.warehouse_id, warehouseId), (0, drizzle_orm_1.eq)(schema_1.warehouseBranches.branch_id, branchId)))
        .limit(1);
    if (!link)
        throw new Errors_1.BadRequest("Branch is not connected to this warehouse");
}
async function formatTransfer(db, row) {
    const lines = await db.select().from(schema_1.transferLines).where((0, drizzle_orm_1.eq)(schema_1.transferLines.transfer_id, row.id));
    const prodIds = Array.from(new Set(lines.map((l) => l.product_id)));
    const [{ byVariantId }, prodRows] = await Promise.all([
        (0, variantService_1.resolveVariantsByProductIds)(db, prodIds),
        prodIds.length > 0
            ? db.select({ id: schema_1.products.id, name: schema_1.products.name }).from(schema_1.products).where((0, drizzle_orm_1.inArray)(schema_1.products.id, prodIds))
            : Promise.resolve([]),
    ]);
    const prodMap = new Map(prodRows.map((p) => [p.id, (0, helpers_1.extractLocalizedName)(p.name).name]));
    const fromType = row.from_branch_id ? "branch" : "warehouse";
    const fromId = (row.from_branch_id ?? row.from_warehouse_id);
    const toType = row.to_branch_id ? "branch" : "warehouse";
    const toId = (row.to_branch_id ?? row.to_warehouse_id);
    const [fromNameRow, toNameRow] = await Promise.all([
        fromType === "branch"
            ? db.select({ name: schema_1.branches.name }).from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, fromId)).limit(1)
            : db.select({ name: schema_1.warehouses.name }).from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, fromId)).limit(1),
        toType === "branch"
            ? db.select({ name: schema_1.branches.name }).from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, toId)).limit(1)
            : db.select({ name: schema_1.warehouses.name }).from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, toId)).limit(1),
    ]);
    return {
        id: row.id,
        reference: row.reference,
        fromType,
        fromId,
        fromName: fromNameRow[0]?.name ?? null,
        toType,
        toId,
        toName: toNameRow[0]?.name ?? null,
        reason: row.reason,
        status: row.status,
        lines: lines.map((l) => ({
            id: l.id,
            productId: l.product_id,
            productName: prodMap.get(l.product_id) ?? "",
            productValueId: l.product_value_id ?? null,
            attributes: l.product_value_id ? (byVariantId.get(l.product_value_id)?.attributes ?? []) : [],
            quantity: (0, helpers_1.toNum)(l.quantity, 0),
            unitCost: l.unit_cost !== null ? (0, helpers_1.toNum)(l.unit_cost) : null,
            serials: (0, helpers_1.parseJsonArray)(l.serials),
        })),
        createdAt: row.createdAt,
    };
}
async function createTransfer(req, res) {
    const db = req.db;
    const { fromType, fromId, toType, toId, reason, lines } = req.body;
    if (fromType === toType && fromId === toId) {
        throw new Errors_1.BadRequest("Source and destination must be different locations");
    }
    const fromLoc = {
        branchId: fromType === "branch" ? fromId : null,
        warehouseId: fromType === "warehouse" ? fromId : null,
    };
    const toLoc = {
        branchId: toType === "branch" ? toId : null,
        warehouseId: toType === "warehouse" ? toId : null,
    };
    // Validate active status
    if (fromType === "branch") {
        const [b] = await db.select().from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, fromId)).limit(1);
        if (!b || b.status !== "active")
            throw new Errors_1.BadRequest("Source branch must be active");
    }
    else {
        const [w] = await db.select().from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, fromId)).limit(1);
        if (!w || w.status !== "active")
            throw new Errors_1.BadRequest("Source warehouse must be active");
    }
    if (toType === "branch") {
        const [b] = await db.select().from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, toId)).limit(1);
        if (!b || b.status !== "active")
            throw new Errors_1.BadRequest("Destination branch must be active");
    }
    else {
        const [w] = await db.select().from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, toId)).limit(1);
        if (!w || w.status !== "active")
            throw new Errors_1.BadRequest("Destination warehouse must be active");
    }
    if (fromType === "warehouse" && toType === "branch") {
        await assertConnected(db, fromId, toId);
    }
    else if (fromType === "branch" && toType === "warehouse") {
        await assertConnected(db, toId, fromId);
    }
    // Validate lines & serials first
    const prepared = [];
    for (const raw of lines) {
        const [prod] = await db
            .select()
            .from(schema_1.products)
            .where((0, drizzle_orm_1.eq)(schema_1.products.id, raw.productId))
            .limit(1);
        if (!prod)
            throw new Errors_1.BadRequest(`Product ${raw.productId} not found`);
        const pvId = await (0, variantService_1.validateProductVariant)(db, prod.id, raw.productValueId ?? null);
        const qty = (0, helpers_1.round3)((0, helpers_1.toNum)(raw.quantity, 0));
        const serials = (0, stockService_1.validateSerialsInput)(Boolean(prod.has_serial), qty, raw.serials);
        if (serials.length > 0) {
            await (0, stockService_1.assertSerialsAtLocation)(db, {
                productId: prod.id,
                productValueId: pvId,
                branchId: fromLoc.branchId,
                warehouseId: fromLoc.warehouseId,
                serials,
            });
        }
        prepared.push({ prod, pvId, qty, serials });
    }
    const created = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const transferId = (0, crypto_1.randomUUID)();
        const reference = (0, helpers_1.generateNumericReference)();
        await tx.insert(schema_1.transfers).values({
            id: transferId,
            reference,
            from_branch_id: fromLoc.branchId,
            from_warehouse_id: fromLoc.warehouseId,
            to_branch_id: toLoc.branchId,
            to_warehouse_id: toLoc.warehouseId,
            reason,
            status: "completed",
        });
        for (const item of prepared) {
            const sourceAvg = (await (0, costService_1.calculateAverageCost)(tx, {
                locationType: fromType,
                locationId: fromId,
                productId: item.prod.id,
                productValueId: item.pvId,
            })) ?? 0;
            const sourceRow = await (0, stockService_1.getStockRow)(tx, item.prod.id, item.pvId, fromLoc);
            const destRow = await (0, stockService_1.getStockRow)(tx, item.prod.id, item.pvId, toLoc);
            const destLastCost = destRow?.last_cost == null && sourceRow?.last_cost != null
                ? (0, helpers_1.toNum)(sourceRow.last_cost)
                : undefined;
            const { newQty: sourceRemaining } = await (0, stockService_1.adjustStockQuantity)(tx, {
                productId: item.prod.id,
                productValueId: item.pvId,
                branchId: fromLoc.branchId,
                warehouseId: fromLoc.warehouseId,
                delta: -item.qty,
            });
            if (sourceRemaining === 0) {
                await (0, stockService_1.adjustStockQuantity)(tx, {
                    productId: item.prod.id,
                    productValueId: item.pvId,
                    branchId: fromLoc.branchId,
                    warehouseId: fromLoc.warehouseId,
                    delta: 0,
                    lastCost: null,
                });
            }
            await (0, stockService_1.adjustStockQuantity)(tx, {
                productId: item.prod.id,
                productValueId: item.pvId,
                branchId: toLoc.branchId,
                warehouseId: toLoc.warehouseId,
                delta: item.qty,
                lastCost: destLastCost,
            });
            if (item.serials.length > 0) {
                await (0, stockService_1.moveSerials)(tx, {
                    productId: item.prod.id,
                    serials: item.serials,
                    toBranchId: toLoc.branchId,
                    toWarehouseId: toLoc.warehouseId,
                    status: "in_stock",
                });
            }
            await tx.insert(schema_1.transferLines).values({
                id: (0, crypto_1.randomUUID)(),
                transfer_id: transferId,
                product_id: item.prod.id,
                product_value_id: item.pvId,
                quantity: (0, helpers_1.toDecimalStr)(item.qty, 3),
                unit_cost: (0, helpers_1.toDecimalStr)(sourceAvg, 2),
                serials: item.serials,
            });
            await (0, movementService_1.writeStockMovement)(tx, {
                productId: item.prod.id,
                productValueId: item.pvId,
                type: "transfer",
                direction: null,
                quantity: item.qty,
                unitPrice: sourceAvg,
                total: (0, helpers_1.round2)(sourceAvg * item.qty),
                reference,
                fromBranchId: fromLoc.branchId,
                fromWarehouseId: fromLoc.warehouseId,
                toBranchId: toLoc.branchId,
                toWarehouseId: toLoc.warehouseId,
                transferId,
                note: reason,
                serials: item.serials,
                sourceType: "transfer",
                sourceId: transferId,
            });
        }
        const [row] = await tx.select().from(schema_1.transfers).where((0, drizzle_orm_1.eq)(schema_1.transfers.id, transferId)).limit(1);
        return row;
    });
    return (0, response_1.SuccessResponse)(res, await formatTransfer(db, created), 201);
}
async function listTransfers(req, res) {
    const db = req.db;
    const { page, limit, offset } = (0, helpers_1.getListPagination)(req);
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.dateFrom, req.query.dateTo);
    const conditions = [];
    if (req.query.fromType === "branch" && req.query.fromId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.transfers.from_branch_id, String(req.query.fromId)));
    }
    else if (req.query.fromType === "warehouse" && req.query.fromId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.transfers.from_warehouse_id, String(req.query.fromId)));
    }
    if (req.query.toType === "branch" && req.query.toId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.transfers.to_branch_id, String(req.query.toId)));
    }
    else if (req.query.toType === "warehouse" && req.query.toId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.transfers.to_warehouse_id, String(req.query.toId)));
    }
    if (start)
        conditions.push((0, drizzle_orm_1.gte)(schema_1.transfers.createdAt, start));
    if (end)
        conditions.push((0, drizzle_orm_1.lte)(schema_1.transfers.createdAt, end));
    if (req.query.productId) {
        const matched = await db
            .select({ tid: schema_1.transferLines.transfer_id })
            .from(schema_1.transferLines)
            .where((0, drizzle_orm_1.eq)(schema_1.transferLines.product_id, String(req.query.productId)));
        if (matched.length === 0)
            return (0, response_1.SuccessResponse)(res, { items: [], page, limit, total: 0 }, 200);
        conditions.push((0, drizzle_orm_1.inArray)(schema_1.transfers.id, Array.from(new Set(matched.map((m) => m.tid)))));
    }
    const whereClause = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.transfers)
        .where(whereClause);
    const rows = await db
        .select()
        .from(schema_1.transfers)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.transfers.createdAt))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map((r) => formatTransfer(db, r)));
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total: Number(countRow?.total || 0) }, 200);
}
async function getTransferById(req, res) {
    const [row] = await req.db
        .select()
        .from(schema_1.transfers)
        .where((0, drizzle_orm_1.eq)(schema_1.transfers.id, req.params.id))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Transfer not found");
    return (0, response_1.SuccessResponse)(res, await formatTransfer(req.db, row), 200);
}
