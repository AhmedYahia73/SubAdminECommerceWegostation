"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listPosMyOrders = listPosMyOrders;
exports.getPosMyOrderById = getPosMyOrderById;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const posOrders_1 = require("../sub_admin/posOrders");
/**
 * GET /api/pos/orders
 * Lists POS orders for the cashier's branch. Defaults to TODAY only when dateFrom & dateTo are omitted.
 */
async function listPosMyOrders(req, res) {
    const db = req.db;
    const branchId = req.cashier.branchId;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const hasCustomDate = Boolean(req.query.dateFrom || req.query.dateTo);
    let start;
    let end;
    if (hasCustomDate) {
        const parsed = (0, helpers_1.parseDateRange)(req.query.dateFrom, req.query.dateTo);
        start = parsed.start;
        end = parsed.end;
    }
    else {
        const todayStr = new Date().toISOString().slice(0, 10);
        const parsed = (0, helpers_1.parseDateRange)(todayStr, todayStr);
        start = parsed.start;
        end = parsed.end;
    }
    const conditions = [(0, drizzle_orm_1.eq)(schema_1.orders.type, "pos"), (0, drizzle_orm_1.eq)(schema_1.orders.branch_id, branchId)];
    if (start)
        conditions.push((0, drizzle_orm_1.gte)(schema_1.orders.createdAt, start));
    if (end)
        conditions.push((0, drizzle_orm_1.lte)(schema_1.orders.createdAt, end));
    if (req.query.paymentStatus) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.payment_status, String(req.query.paymentStatus)));
    }
    if (search) {
        conditions.push((0, drizzle_orm_1.like)(schema_1.orders.order_number, `%${search}%`));
    }
    const whereClause = (0, drizzle_orm_1.and)(...conditions);
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.orders)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.orders)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.orders.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, {
        orders: rows.map((row) => ({
            id: row.id,
            order_number: row.order_number,
            price: (0, helpers_1.toNum)(row.price, 0),
            discount: (0, helpers_1.toNum)(row.discount, 0),
            tax: (0, helpers_1.toNum)(row.tax, 0),
            final_price: (0, helpers_1.toNum)(row.final_price, 0),
            interestAmount: (0, helpers_1.toNum)(row.interest_amount, 0),
            paidAmount: (0, helpers_1.toNum)(row.paid_amount, 0),
            dueAmount: (0, helpers_1.toNum)(row.due_amount, 0),
            paymentStatus: row.payment_status,
            payment_method: row.payment_method,
            status: row.status,
            branchId: row.branch_id ?? null,
            branchName: row.branch_name ?? null,
            pointOfSaleId: row.point_of_sale_id ?? null,
            pointOfSaleName: row.point_of_sale_name ?? null,
            cashierId: row.cashier_id ?? null,
            cashierName: row.cashier_name ?? null,
            createdAt: row.createdAt,
        })),
        page,
        limit,
        total,
    }, 200);
}
async function getPosMyOrderById(req, res) {
    const db = req.db;
    const branchId = req.cashier.branchId;
    const [row] = await db
        .select()
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.id, req.params.id), (0, drizzle_orm_1.eq)(schema_1.orders.type, "pos"), (0, drizzle_orm_1.eq)(schema_1.orders.branch_id, branchId)))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Order not found");
    return (0, response_1.SuccessResponse)(res, { order: await (0, posOrders_1.formatPosOrder)(db, row) }, 200);
}
