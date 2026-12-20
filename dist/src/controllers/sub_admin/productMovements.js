"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getProductMovements = getProductMovements;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const variantService_1 = require("../../services/pos/variantService");
async function getProductMovements(req, res) {
    const db = req.db;
    const productId = req.params.id;
    const [prod] = await db.select().from(schema_1.products).where((0, drizzle_orm_1.eq)(schema_1.products.id, productId)).limit(1);
    if (!prod)
        throw new Errors_1.NotFound("Product not found");
    const { page, limit, offset } = (0, helpers_1.getListPagination)(req);
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.dateFrom, req.query.dateTo);
    const branchId = typeof req.query.branchId === "string" ? req.query.branchId.trim() : "";
    const warehouseId = typeof req.query.warehouseId === "string" ? req.query.warehouseId.trim() : "";
    const typeFilter = typeof req.query.type === "string" ? req.query.type.trim() : "";
    const baseConditions = [(0, drizzle_orm_1.eq)(schema_1.stockMovements.product_id, productId)];
    if (start)
        baseConditions.push((0, drizzle_orm_1.gte)(schema_1.stockMovements.createdAt, start));
    if (end)
        baseConditions.push((0, drizzle_orm_1.lte)(schema_1.stockMovements.createdAt, end));
    if (branchId) {
        baseConditions.push((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.stockMovements.branch_id, branchId), (0, drizzle_orm_1.eq)(schema_1.stockMovements.from_branch_id, branchId), (0, drizzle_orm_1.eq)(schema_1.stockMovements.to_branch_id, branchId)));
    }
    if (warehouseId) {
        baseConditions.push((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.stockMovements.warehouse_id, warehouseId), (0, drizzle_orm_1.eq)(schema_1.stockMovements.from_warehouse_id, warehouseId), (0, drizzle_orm_1.eq)(schema_1.stockMovements.to_warehouse_id, warehouseId)));
    }
    // Summary across the whole filter (ignoring `type` filter)
    const summaryRows = await db
        .select({
        type: schema_1.stockMovements.type,
        qty: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.stockMovements.quantity}), 0)`,
        amt: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.stockMovements.total}), 0)`,
    })
        .from(schema_1.stockMovements)
        .where((0, drizzle_orm_1.and)(...baseConditions))
        .groupBy(schema_1.stockMovements.type);
    const salesSum = summaryRows.find((r) => r.type === "sale");
    const purchSum = summaryRows.find((r) => r.type === "purchase");
    const listConditions = [...baseConditions];
    if (typeFilter)
        listConditions.push((0, drizzle_orm_1.eq)(schema_1.stockMovements.type, typeFilter));
    const whereClause = (0, drizzle_orm_1.and)(...listConditions);
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.stockMovements)
        .where(whereClause);
    const rows = await db
        .select()
        .from(schema_1.stockMovements)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.stockMovements.createdAt))
        .limit(limit)
        .offset(offset);
    const branchIds = Array.from(new Set(rows
        .flatMap((r) => [r.branch_id, r.from_branch_id, r.to_branch_id])
        .filter(Boolean)));
    const whIds = Array.from(new Set(rows
        .flatMap((r) => [r.warehouse_id, r.from_warehouse_id, r.to_warehouse_id])
        .filter(Boolean)));
    const transferIds = Array.from(new Set(rows.map((r) => r.transfer_id).filter(Boolean)));
    const [branchRows, whRows, trRows, { byVariantId }] = await Promise.all([
        branchIds.length > 0
            ? db.select({ id: schema_1.branches.id, name: schema_1.branches.name }).from(schema_1.branches).where((0, drizzle_orm_1.inArray)(schema_1.branches.id, branchIds))
            : Promise.resolve([]),
        whIds.length > 0
            ? db.select({ id: schema_1.warehouses.id, name: schema_1.warehouses.name }).from(schema_1.warehouses).where((0, drizzle_orm_1.inArray)(schema_1.warehouses.id, whIds))
            : Promise.resolve([]),
        transferIds.length > 0
            ? db.select({ id: schema_1.transfers.id, reason: schema_1.transfers.reason }).from(schema_1.transfers).where((0, drizzle_orm_1.inArray)(schema_1.transfers.id, transferIds))
            : Promise.resolve([]),
        (0, variantService_1.resolveVariantsByProductIds)(db, [productId]),
    ]);
    const branchMap = new Map(branchRows.map((b) => [b.id, b.name]));
    const whMap = new Map(whRows.map((w) => [w.id, w.name]));
    const trMap = new Map(trRows.map((t) => [t.id, t.reason]));
    const items = rows.map((r) => {
        const isTransfer = r.type === "transfer";
        let transferObj = null;
        if (isTransfer) {
            const fromType = r.from_branch_id ? "branch" : "warehouse";
            const fromId = (r.from_branch_id ?? r.from_warehouse_id);
            const toType = r.to_branch_id ? "branch" : "warehouse";
            const toId = (r.to_branch_id ?? r.to_warehouse_id);
            transferObj = {
                id: r.transfer_id ?? r.source_id,
                reason: (r.transfer_id ? trMap.get(r.transfer_id) : null) ?? r.note ?? "",
                from: {
                    type: fromType,
                    id: fromId,
                    name: (fromType === "branch" ? branchMap.get(fromId) : whMap.get(fromId)) ?? null,
                },
                to: {
                    type: toType,
                    id: toId,
                    name: (toType === "branch" ? branchMap.get(toId) : whMap.get(toId)) ?? null,
                },
            };
        }
        return {
            id: r.id,
            date: (0, helpers_1.toIsoDate)(r.createdAt),
            createdAt: r.createdAt,
            type: r.type,
            direction: isTransfer ? null : r.direction,
            quantity: (0, helpers_1.toNum)(r.quantity, 0),
            unitPrice: (0, helpers_1.toNum)(r.unit_price, 0),
            total: (0, helpers_1.toNum)(r.total, 0),
            reference: r.reference,
            branchId: isTransfer ? null : r.branch_id ?? null,
            branchName: isTransfer ? null : r.branch_id ? (branchMap.get(r.branch_id) ?? null) : null,
            warehouseId: isTransfer ? null : r.warehouse_id ?? null,
            warehouseName: isTransfer
                ? null
                : r.warehouse_id
                    ? (whMap.get(r.warehouse_id) ?? null)
                    : null,
            note: r.note ?? null,
            party: !isTransfer && r.party_type
                ? { type: r.party_type, id: r.party_id ?? null, name: r.party_name ?? null }
                : null,
            productValueId: r.product_value_id ?? null,
            attributes: r.product_value_id ? (byVariantId.get(r.product_value_id)?.attributes ?? []) : [],
            serials: (0, helpers_1.parseJsonArray)(r.serials),
            transfer: transferObj,
        };
    });
    return (0, response_1.SuccessResponse)(res, {
        product: { id: prod.id, name: (0, helpers_1.extractLocalizedName)(prod.name).name },
        sales: {
            quantity: (0, helpers_1.round3)((0, helpers_1.toNum)(salesSum?.qty, 0)),
            amount: (0, helpers_1.round2)((0, helpers_1.toNum)(salesSum?.amt, 0)),
        },
        purchases: {
            quantity: (0, helpers_1.round3)((0, helpers_1.toNum)(purchSum?.qty, 0)),
            amount: (0, helpers_1.round2)((0, helpers_1.toNum)(purchSum?.amt, 0)),
        },
        movements: {
            items,
            page,
            limit,
            total: Number(countRow?.total || 0),
        },
    }, 200);
}
