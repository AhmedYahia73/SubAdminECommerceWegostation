"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listLedger = listLedger;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
async function listLedger(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const conditions = [];
    if (req.query.dateFrom) {
        conditions.push((0, drizzle_orm_1.gte)(schema_1.ledgerEntries.date, String(req.query.dateFrom)));
    }
    if (req.query.dateTo) {
        conditions.push((0, drizzle_orm_1.lte)(schema_1.ledgerEntries.date, String(req.query.dateTo)));
    }
    if (req.query.transactionType) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.ledgerEntries.transaction_type, String(req.query.transactionType)));
    }
    if (req.query.actionType) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.ledgerEntries.action_type, String(req.query.actionType)));
    }
    if (req.query.reference) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.ledgerEntries.reference, String(req.query.reference)));
    }
    if (search) {
        const pattern = `%${search}%`;
        const matchedProds = await db
            .select({ id: schema_1.products.id })
            .from(schema_1.products)
            .where((0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.products.name, pattern), (0, drizzle_orm_1.like)(schema_1.products.code, pattern), (0, drizzle_orm_1.like)(schema_1.products.scan_code, pattern)));
        const searchOr = [(0, drizzle_orm_1.like)(schema_1.ledgerEntries.product_name, pattern)];
        if (matchedProds.length > 0) {
            searchOr.push((0, drizzle_orm_1.inArray)(schema_1.ledgerEntries.product_id, matchedProds.map((p) => p.id)));
        }
        conditions.push((0, drizzle_orm_1.or)(...searchOr));
    }
    const whereClause = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.ledgerEntries)
        .where(whereClause);
    const rows = await db
        .select()
        .from(schema_1.ledgerEntries)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.ledgerEntries.createdAt))
        .limit(limit)
        .offset(offset);
    const prodIds = Array.from(new Set(rows.map((r) => r.product_id).filter(Boolean)));
    const prodRows = prodIds.length > 0
        ? await db
            .select({ id: schema_1.products.id, code: schema_1.products.code, scanCode: schema_1.products.scan_code })
            .from(schema_1.products)
            .where((0, drizzle_orm_1.inArray)(schema_1.products.id, prodIds))
        : [];
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const items = rows.map((r) => {
        const p = r.product_id ? prodMap.get(r.product_id) : undefined;
        return {
            id: r.id,
            date: r.date,
            transactionType: r.transaction_type,
            actionType: r.action_type,
            amount: (0, helpers_1.toNum)(r.amount, 0),
            reference: r.reference,
            productId: r.product_id ?? null,
            name: r.product_name ?? null,
            code: p?.code ?? null,
            scanCode: p?.scanCode ?? null,
        };
    });
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total: Number(countRow?.total || 0) }, 200);
}
