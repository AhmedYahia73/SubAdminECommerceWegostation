"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.previewStocking = previewStocking;
exports.confirmStocking = confirmStocking;
exports.listStockings = listStockings;
exports.getStockingById = getStockingById;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const costService_1 = require("../../services/pos/costService");
const helpers_1 = require("../../services/pos/helpers");
const ledgerService_1 = require("../../services/pos/ledgerService");
const movementService_1 = require("../../services/pos/movementService");
const purchaseService_1 = require("../../services/pos/purchaseService");
const stockService_1 = require("../../services/pos/stockService");
const variantService_1 = require("../../services/pos/variantService");
async function previewStocking(req, res) {
    const db = req.db;
    const { type, branchId, warehouseId, productIds = [] } = req.body;
    const loc = (0, helpers_1.extractSingleLocation)(branchId, warehouseId);
    if (!loc)
        throw new Errors_1.BadRequest("Exactly one of branchId and warehouseId is required");
    let locationObj;
    if (loc.type === "branch") {
        const [b] = await db.select().from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, loc.id)).limit(1);
        if (!b)
            throw new Errors_1.NotFound("Branch not found");
        locationObj = {
            type: "branch",
            id: b.id,
            name: b.name,
            stock: (0, helpers_1.toNum)(b.stock, 0),
            showedStock: (0, helpers_1.toNum)(b.showed_stock, 0),
            hideStock: (0, helpers_1.toNum)(b.hide_stock, 0),
        };
    }
    else {
        const [w] = await db.select().from(schema_1.warehouses).where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, loc.id)).limit(1);
        if (!w)
            throw new Errors_1.NotFound("Warehouse not found");
        locationObj = {
            type: "warehouse",
            id: w.id,
            name: w.name,
            stock: (0, helpers_1.toNum)(w.stock, 0),
        };
    }
    let targetProductIds = [];
    if (type === "full") {
        if (productIds.length > 0)
            throw new Errors_1.BadRequest("productIds must be empty for full stocking");
        const stockRows = await db
            .select({ pid: schema_1.productStock.product_id })
            .from(schema_1.productStock)
            .where(loc.branchId
            ? (0, drizzle_orm_1.eq)(schema_1.productStock.branch_id, loc.branchId)
            : (0, drizzle_orm_1.eq)(schema_1.productStock.warehouse_id, loc.warehouseId));
        targetProductIds = Array.from(new Set(stockRows.map((s) => s.pid)));
    }
    else {
        if (productIds.length === 0) {
            throw new Errors_1.BadRequest("productIds is required for partial stocking");
        }
        targetProductIds = Array.from(new Set(productIds));
    }
    if (targetProductIds.length === 0) {
        return (0, response_1.SuccessResponse)(res, { location: locationObj, lines: [] }, 200);
    }
    const prodRows = await db.select().from(schema_1.products).where((0, drizzle_orm_1.inArray)(schema_1.products.id, targetProductIds));
    if (type === "partial" && prodRows.length !== targetProductIds.length) {
        throw new Errors_1.BadRequest("One or more productIds do not exist");
    }
    const [{ byProductId }, stockRows, serialRows] = await Promise.all([
        (0, variantService_1.resolveVariantsByProductIds)(db, targetProductIds),
        db
            .select()
            .from(schema_1.productStock)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(schema_1.productStock.product_id, targetProductIds), loc.branchId
            ? (0, drizzle_orm_1.eq)(schema_1.productStock.branch_id, loc.branchId)
            : (0, drizzle_orm_1.eq)(schema_1.productStock.warehouse_id, loc.warehouseId))),
        db
            .select()
            .from(schema_1.productSerials)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(schema_1.productSerials.product_id, targetProductIds), (0, drizzle_orm_1.eq)(schema_1.productSerials.status, "in_stock"), loc.branchId
            ? (0, drizzle_orm_1.eq)(schema_1.productSerials.branch_id, loc.branchId)
            : (0, drizzle_orm_1.eq)(schema_1.productSerials.warehouse_id, loc.warehouseId))),
    ]);
    const lines = [];
    for (const p of prodRows) {
        const variants = byProductId.get(p.id) ?? [];
        const name = (0, helpers_1.extractLocalizedName)(p.name).name;
        if (variants.length === 0) {
            const sr = stockRows.find((s) => s.product_id === p.id && !s.product_value_id);
            lines.push({
                productId: p.id,
                productValueId: null,
                name,
                hasSerial: Boolean(p.has_serial),
                attributes: [],
                systemQty: sr ? (0, helpers_1.toNum)(sr.quantity, 0) : 0,
                serials: serialRows
                    .filter((s) => s.product_id === p.id && !s.product_value_id)
                    .map((s) => s.serial),
            });
        }
        else {
            for (const v of variants) {
                const sr = stockRows.find((s) => s.product_id === p.id && s.product_value_id === v.productValueId);
                lines.push({
                    productId: p.id,
                    productValueId: v.productValueId,
                    name,
                    hasSerial: Boolean(p.has_serial),
                    attributes: v.attributes,
                    systemQty: sr ? (0, helpers_1.toNum)(sr.quantity, 0) : 0,
                    serials: serialRows
                        .filter((s) => s.product_id === p.id && s.product_value_id === v.productValueId)
                        .map((s) => s.serial),
                });
            }
        }
    }
    return (0, response_1.SuccessResponse)(res, { location: locationObj, lines }, 200);
}
async function confirmStocking(req, res) {
    const db = req.db;
    const { type, branchId, warehouseId, showedStock, hideStock, supplierId = null, lines } = req.body;
    const loc = (0, helpers_1.extractSingleLocation)(branchId, warehouseId);
    if (!loc)
        throw new Errors_1.BadRequest("Exactly one of branchId and warehouseId is required");
    const [settingRow] = await db
        .select({ stock_purchase: schema_1.settings.stock_purchase })
        .from(schema_1.settings)
        .limit(1);
    const allowDirectEdit = Boolean(settingRow?.stock_purchase);
    if (type === "full" && loc.type === "branch") {
        if (showedStock == null || hideStock == null) {
            throw new Errors_1.BadRequest("showedStock and hideStock are required for full branch stocking");
        }
        const countedTotal = (0, helpers_1.round3)(lines.reduce((sum, l) => sum + (0, helpers_1.toNum)(l.countedQty, 0), 0));
        if ((0, helpers_1.round3)((0, helpers_1.toNum)(showedStock, 0) + (0, helpers_1.toNum)(hideStock, 0)) !== countedTotal) {
            throw new Errors_1.BadRequest("showedStock + hideStock must equal sum of countedQty");
        }
    }
    else if (showedStock != null || hideStock != null) {
        throw new Errors_1.BadRequest("showedStock and hideStock must be omitted for partial or warehouse stocking");
    }
    const lineProdIds = Array.from(new Set(lines.map((l) => String(l.productId))));
    const [prodRows, locSerialRows] = await Promise.all([
        db.select({ id: schema_1.products.id, has_serial: schema_1.products.has_serial }).from(schema_1.products).where((0, drizzle_orm_1.inArray)(schema_1.products.id, lineProdIds)),
        db
            .select()
            .from(schema_1.productSerials)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(schema_1.productSerials.product_id, lineProdIds), (0, drizzle_orm_1.eq)(schema_1.productSerials.status, "in_stock"), loc.branchId
            ? (0, drizzle_orm_1.eq)(schema_1.productSerials.branch_id, loc.branchId)
            : (0, drizzle_orm_1.eq)(schema_1.productSerials.warehouse_id, loc.warehouseId))),
    ]);
    const prodHasSerialMap = new Map(prodRows.map((p) => [p.id, Boolean(p.has_serial)]));
    const purchaseLinesInput = [];
    const lineSerialDiffs = new Map();
    let hasPurchase = false;
    for (let idx = 0; idx < lines.length; idx++) {
        const l = lines[idx];
        if (!prodHasSerialMap.has(l.productId)) {
            throw new Errors_1.BadRequest(`Product ${l.productId} not found`);
        }
        const hasSerial = prodHasSerialMap.get(l.productId);
        const sr = await (0, stockService_1.getStockRow)(db, l.productId, l.productValueId ?? null, loc);
        const currentSys = sr ? (0, helpers_1.toNum)(sr.quantity, 0) : 0;
        if ((0, helpers_1.round3)((0, helpers_1.toNum)(l.systemQty, 0)) !== (0, helpers_1.round3)(currentSys)) {
            throw new Errors_1.ConflictError("Stock changed, preview again");
        }
        const countedQty = (0, helpers_1.round3)((0, helpers_1.toNum)(l.countedQty, 0));
        const validatedSerials = (0, stockService_1.validateSerialsInput)(hasSerial, countedQty, l.serials);
        const currentSerials = locSerialRows
            .filter((s) => s.product_id === l.productId &&
            (s.product_value_id ?? null) === (l.productValueId ?? null))
            .map((s) => s.serial);
        const currentSet = new Set(currentSerials);
        const countedSet = new Set(validatedSerials);
        const addedSerials = validatedSerials.filter((s) => !currentSet.has(s));
        const missingSerials = currentSerials.filter((s) => !countedSet.has(s));
        lineSerialDiffs.set(idx, { added: addedSerials, missing: missingSerials });
        const diff = (0, helpers_1.round3)(countedQty - currentSys);
        if (hasSerial && diff > 0 && addedSerials.length !== diff) {
            throw new Errors_1.BadRequest("Added serials count must match excess quantity");
        }
        if (hasSerial && diff < 0 && missingSerials.length !== Math.abs(diff)) {
            throw new Errors_1.BadRequest("Missing serials count must match shortage quantity");
        }
        if (diff === 0 && l.adjustment !== "none") {
            throw new Errors_1.BadRequest("Adjustment must be 'none' when difference is 0");
        }
        if (diff > 0 && !["purchase", "edit"].includes(l.adjustment)) {
            throw new Errors_1.BadRequest("Excess quantity must use 'purchase' or 'edit'");
        }
        if (diff < 0 && !["waste", "edit"].includes(l.adjustment)) {
            throw new Errors_1.BadRequest("Shortage quantity must use 'waste' or 'edit'");
        }
        if (l.adjustment === "edit") {
            if (!allowDirectEdit) {
                throw new Errors_1.BadRequest("Direct 'edit' adjustment is disabled by settings.stockPurchase; use 'purchase' or 'waste'");
            }
            if (!l.note)
                throw new Errors_1.BadRequest("note is required for 'edit' adjustment");
        }
        if (l.adjustment === "waste" && !l.note) {
            throw new Errors_1.BadRequest("note is required for 'waste' adjustment");
        }
        if (l.adjustment === "purchase") {
            hasPurchase = true;
            if (!l.note || l.cost == null) {
                throw new Errors_1.BadRequest("note and cost are required for 'purchase' adjustment");
            }
            purchaseLinesInput.push({
                productId: l.productId,
                productValueId: l.productValueId ?? null,
                quantity: diff,
                serials: hasSerial ? addedSerials : [],
                cost: (0, helpers_1.toNum)(l.cost, 0),
                discount: 0,
                tax: 0,
            });
        }
    }
    if (hasPurchase) {
        if (!supplierId)
            throw new Errors_1.BadRequest("supplierId is required when any line uses 'purchase'");
        const [sup] = await db.select().from(schema_1.suppliers).where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, supplierId)).limit(1);
        if (!sup)
            throw new Errors_1.BadRequest("Supplier not found");
    }
    else if (supplierId) {
        throw new Errors_1.BadRequest("supplierId must be null when no line uses 'purchase'");
    }
    const stockingId = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const sid = (0, crypto_1.randomUUID)();
        let purchaseId = null;
        let purchaseLineIds = [];
        if (hasPurchase) {
            const pResult = await (0, purchaseService_1.createPurchaseRecord)(tx, {
                warehouseId: loc.warehouseId,
                branchId: loc.branchId,
                supplierId: supplierId,
                paymentType: "later",
                generalTaxRate: null,
                generalDiscount: 0,
                shippingCost: 0,
                payments: [],
                lines: purchaseLinesInput,
                source: "stocking",
                stockingId: sid,
            });
            purchaseId = pResult.purchaseId;
            purchaseLineIds = pResult.lineIds;
        }
        await tx.insert(schema_1.stockings).values({
            id: sid,
            type,
            branch_id: loc.branchId,
            warehouse_id: loc.warehouseId,
            showed_stock: showedStock != null ? (0, helpers_1.toDecimalStr)(showedStock, 3) : null,
            hide_stock: hideStock != null ? (0, helpers_1.toDecimalStr)(hideStock, 3) : null,
            supplier_id: supplierId,
            purchase_id: purchaseId,
        });
        if (type === "full" && loc.type === "branch") {
            const countedTotal = (0, helpers_1.round3)(lines.reduce((sum, l) => sum + (0, helpers_1.toNum)(l.countedQty, 0), 0));
            await tx
                .update(schema_1.branches)
                .set({
                stock: (0, helpers_1.toDecimalStr)(countedTotal, 3),
                showed_stock: (0, helpers_1.toDecimalStr)((0, helpers_1.toNum)(showedStock, 0), 3),
                hide_stock: (0, helpers_1.toDecimalStr)((0, helpers_1.toNum)(hideStock, 0), 3),
            })
                .where((0, drizzle_orm_1.eq)(schema_1.branches.id, loc.id));
        }
        let purchaseIdx = 0;
        for (let idx = 0; idx < lines.length; idx++) {
            const l = lines[idx];
            const serialDiff = lineSerialDiffs.get(idx) ?? { added: [], missing: [] };
            const diff = (0, helpers_1.round3)((0, helpers_1.toNum)(l.countedQty, 0) - (0, helpers_1.toNum)(l.systemQty, 0));
            let createdWasteId = null;
            let linkedPurchaseLineId = null;
            if (l.adjustment === "purchase") {
                linkedPurchaseLineId = purchaseLineIds[purchaseIdx++] ?? null;
            }
            else if (l.adjustment === "edit") {
                await (0, stockService_1.setStockQuantity)(tx, {
                    productId: l.productId,
                    productValueId: l.productValueId ?? null,
                    branchId: loc.branchId,
                    warehouseId: loc.warehouseId,
                    quantity: (0, helpers_1.toNum)(l.countedQty, 0),
                });
                if (serialDiff.missing.length > 0) {
                    await (0, stockService_1.moveSerials)(tx, {
                        productId: l.productId,
                        serials: serialDiff.missing,
                        toBranchId: null,
                        toWarehouseId: null,
                        status: "wasted",
                    });
                }
                if (serialDiff.added.length > 0) {
                    await (0, stockService_1.addSerialsOnPurchase)(tx, {
                        productId: l.productId,
                        productValueId: l.productValueId ?? null,
                        branchId: loc.branchId,
                        warehouseId: loc.warehouseId,
                        purchaseLineId: sid,
                        serials: serialDiff.added,
                    });
                }
                const [prod] = await tx.select({ name: schema_1.products.name }).from(schema_1.products).where((0, drizzle_orm_1.eq)(schema_1.products.id, l.productId)).limit(1);
                await (0, ledgerService_1.writeLedgerEntry)(tx, {
                    transactionType: "adjustment",
                    actionType: diff > 0 ? "debit" : "credit",
                    amount: 0,
                    reference: sid,
                    productId: l.productId,
                    productName: prod ? (0, helpers_1.extractLocalizedName)(prod.name).name : "",
                    sourceType: "stocking",
                    sourceId: sid,
                });
                await (0, movementService_1.writeStockMovement)(tx, {
                    productId: l.productId,
                    productValueId: l.productValueId ?? null,
                    type: "adjustment",
                    direction: diff > 0 ? "in" : "out",
                    quantity: Math.abs(diff),
                    unitPrice: 0,
                    total: 0,
                    reference: sid,
                    branchId: loc.branchId,
                    warehouseId: loc.warehouseId,
                    note: l.note ?? null,
                    serials: l.serials ?? [],
                    sourceType: "stocking",
                    sourceId: sid,
                });
            }
            else if (l.adjustment === "waste") {
                const missingQty = Math.abs(diff);
                const avgCost = (await (0, costService_1.calculateAverageCost)(tx, {
                    locationType: loc.type,
                    locationId: loc.id,
                    productId: l.productId,
                    productValueId: l.productValueId ?? null,
                })) ?? 0;
                await (0, stockService_1.adjustStockQuantity)(tx, {
                    productId: l.productId,
                    productValueId: l.productValueId ?? null,
                    branchId: loc.branchId,
                    warehouseId: loc.warehouseId,
                    delta: -missingQty,
                });
                if (serialDiff.missing.length > 0) {
                    await (0, stockService_1.moveSerials)(tx, {
                        productId: l.productId,
                        serials: serialDiff.missing,
                        toBranchId: null,
                        toWarehouseId: null,
                        status: "wasted",
                    });
                }
                createdWasteId = (0, crypto_1.randomUUID)();
                await tx.insert(schema_1.wastedProducts).values({
                    id: createdWasteId,
                    product_id: l.productId,
                    product_value_id: l.productValueId ?? null,
                    quantity: (0, helpers_1.toDecimalStr)(missingQty, 3),
                    serials: serialDiff.missing,
                    branch_id: loc.branchId,
                    warehouse_id: loc.warehouseId,
                    note: l.note ?? null,
                    unit_cost: (0, helpers_1.toDecimalStr)(avgCost, 2),
                    stocking_id: sid,
                });
                const [prod] = await tx.select({ name: schema_1.products.name }).from(schema_1.products).where((0, drizzle_orm_1.eq)(schema_1.products.id, l.productId)).limit(1);
                const total = (0, helpers_1.round2)(missingQty * avgCost);
                await (0, ledgerService_1.writeLedgerEntry)(tx, {
                    transactionType: "waste",
                    actionType: "credit",
                    amount: total,
                    reference: createdWasteId,
                    productId: l.productId,
                    productName: prod ? (0, helpers_1.extractLocalizedName)(prod.name).name : "",
                    sourceType: "waste",
                    sourceId: createdWasteId,
                });
                await (0, movementService_1.writeStockMovement)(tx, {
                    productId: l.productId,
                    productValueId: l.productValueId ?? null,
                    type: "waste",
                    direction: "out",
                    quantity: missingQty,
                    unitPrice: avgCost,
                    total,
                    reference: createdWasteId,
                    branchId: loc.branchId,
                    warehouseId: loc.warehouseId,
                    note: l.note ?? null,
                    serials: l.serials ?? [],
                    sourceType: "waste",
                    sourceId: createdWasteId,
                });
            }
            await tx.insert(schema_1.stockingLines).values({
                id: (0, crypto_1.randomUUID)(),
                stocking_id: sid,
                product_id: l.productId,
                product_value_id: l.productValueId ?? null,
                system_qty: (0, helpers_1.toDecimalStr)((0, helpers_1.toNum)(l.systemQty, 0), 3),
                counted_qty: (0, helpers_1.toDecimalStr)((0, helpers_1.toNum)(l.countedQty, 0), 3),
                difference: (0, helpers_1.toDecimalStr)(diff, 3),
                adjustment: l.adjustment,
                note: l.note ?? null,
                cost: l.cost != null ? (0, helpers_1.toDecimalStr)(l.cost, 2) : null,
                serials: l.serials ?? [],
                purchase_line_id: linkedPurchaseLineId,
                wasted_product_id: createdWasteId,
            });
        }
        return sid;
    });
    return getStockingByIdInternal(db, stockingId, res, 201);
}
async function getStockingByIdInternal(db, id, res, code = 200) {
    const [row] = await db.select().from(schema_1.stockings).where((0, drizzle_orm_1.eq)(schema_1.stockings.id, id)).limit(1);
    if (!row)
        throw new Errors_1.NotFound("Stocking record not found");
    const lines = await db.select().from(schema_1.stockingLines).where((0, drizzle_orm_1.eq)(schema_1.stockingLines.stocking_id, id));
    return (0, response_1.SuccessResponse)(res, {
        id: row.id,
        type: row.type,
        branchId: row.branch_id ?? null,
        warehouseId: row.warehouse_id ?? null,
        showedStock: row.showed_stock !== null ? (0, helpers_1.toNum)(row.showed_stock) : null,
        hideStock: row.hide_stock !== null ? (0, helpers_1.toNum)(row.hide_stock) : null,
        supplierId: row.supplier_id ?? null,
        purchaseId: row.purchase_id ?? null,
        lines: lines.map((l) => ({
            id: l.id,
            productId: l.product_id,
            productValueId: l.product_value_id ?? null,
            systemQty: (0, helpers_1.toNum)(l.system_qty, 0),
            countedQty: (0, helpers_1.toNum)(l.counted_qty, 0),
            difference: (0, helpers_1.toNum)(l.difference, 0),
            adjustment: l.adjustment,
            note: l.note ?? null,
            cost: l.cost !== null ? (0, helpers_1.toNum)(l.cost) : null,
            serials: (0, helpers_1.parseJsonArray)(l.serials),
            purchaseId: l.purchase_line_id ? row.purchase_id : null,
            wastedProductId: l.wasted_product_id ?? null,
        })),
        createdAt: row.createdAt,
    }, code);
}
async function listStockings(req, res) {
    const db = req.db;
    const { page, limit, offset } = (0, helpers_1.getListPagination)(req);
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.dateFrom, req.query.dateTo);
    const conditions = [];
    if (req.query.branchId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.stockings.branch_id, String(req.query.branchId)));
    if (req.query.warehouseId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.stockings.warehouse_id, String(req.query.warehouseId)));
    if (req.query.type)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.stockings.type, String(req.query.type)));
    if (start)
        conditions.push((0, drizzle_orm_1.gte)(schema_1.stockings.createdAt, start));
    if (end)
        conditions.push((0, drizzle_orm_1.lte)(schema_1.stockings.createdAt, end));
    const whereClause = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.stockings)
        .where(whereClause);
    const rows = await db
        .select()
        .from(schema_1.stockings)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.stockings.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, {
        items: rows.map((r) => ({
            id: r.id,
            type: r.type,
            branchId: r.branch_id ?? null,
            warehouseId: r.warehouse_id ?? null,
            purchaseId: r.purchase_id ?? null,
            createdAt: r.createdAt,
        })),
        page,
        limit,
        total: Number(countRow?.total || 0),
    }, 200);
}
async function getStockingById(req, res) {
    return getStockingByIdInternal(req.db, req.params.id, res, 200);
}
