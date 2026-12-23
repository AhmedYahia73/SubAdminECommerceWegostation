"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listAllPosOnlineOrders = listAllPosOnlineOrders;
exports.makePosOnlineOrdersByStatusHandler = makePosOnlineOrdersByStatusHandler;
exports.getPosOnlineOrderById = getPosOnlineOrderById;
exports.updatePosOnlineOrderStatus = updatePosOnlineOrderStatus;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const posOrders_1 = require("../sub_admin/posOrders");
const socket_1 = require("../../utils/socket");
async function queryBranchOnlineOrders(req, statusFilter) {
    const db = req.db;
    const c = req.cashier;
    const branchId = c.branchId;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.dateFrom, req.query.dateTo);
    const conditions = [
        (0, drizzle_orm_1.eq)(schema_1.orders.type, "online"),
        (0, drizzle_orm_1.eq)(schema_1.orders.branch_id, branchId),
        (0, drizzle_orm_1.or)((0, drizzle_orm_1.isNull)(schema_1.orders.handled_by_cashier_id), (0, drizzle_orm_1.eq)(schema_1.orders.handled_by_cashier_id, c.id)),
    ];
    if (statusFilter)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.status, statusFilter));
    if (start)
        conditions.push((0, drizzle_orm_1.gte)(schema_1.orders.createdAt, start));
    if (end)
        conditions.push((0, drizzle_orm_1.lte)(schema_1.orders.createdAt, end));
    if (search)
        conditions.push((0, drizzle_orm_1.like)(schema_1.orders.order_number, `%${search}%`));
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
    return {
        orders: rows.map((row) => ({
            id: row.id,
            order_number: row.order_number,
            price: (0, helpers_1.toNum)(row.price, 0),
            discount: (0, helpers_1.toNum)(row.discount, 0),
            tax: (0, helpers_1.toNum)(row.tax, 0),
            final_price: (0, helpers_1.toNum)(row.final_price, 0),
            shiping_price: (0, helpers_1.toNum)(row.shiping_price, 0),
            payment_method: row.payment_method,
            customer_name: row.customer_name ?? null,
            customer_phone: row.customer_phone ?? null,
            status: row.status,
            reject_reason: row.reject_reason ?? null,
            branchId: row.branch_id ?? null,
            branchName: row.branch_name ?? null,
            handledByCashierId: row.handled_by_cashier_id ?? null,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
        })),
        page,
        limit,
        total,
    };
}
async function listAllPosOnlineOrders(req, res) {
    return (0, response_1.SuccessResponse)(res, await queryBranchOnlineOrders(req), 200);
}
function makePosOnlineOrdersByStatusHandler(status) {
    return async (req, res) => {
        return (0, response_1.SuccessResponse)(res, await queryBranchOnlineOrders(req, status), 200);
    };
}
async function getPosOnlineOrderById(req, res) {
    const db = req.db;
    const c = req.cashier;
    const [row] = await db
        .select()
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.id, req.params.id), (0, drizzle_orm_1.eq)(schema_1.orders.type, "online"), (0, drizzle_orm_1.eq)(schema_1.orders.branch_id, c.branchId)))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Online order not found for this branch");
    if (row.handled_by_cashier_id && row.handled_by_cashier_id !== c.id) {
        throw new Errors_1.ForbiddenError("This online order is already being handled by another cashier");
    }
    return (0, response_1.SuccessResponse)(res, { order: await (0, posOrders_1.formatPosOrder)(db, row) }, 200);
}
/**
 * Atomically claims an unclaimed branch online order (or updates one already claimed by this cashier)
 * and broadcasts real-time Socket.IO events so other cashiers in the branch immediately remove it.
 */
async function updatePosOnlineOrderStatus(req, res) {
    const db = req.db;
    const c = req.cashier;
    const branchId = c.branchId;
    const { id } = req.params;
    const { status, reject_reason } = req.body;
    const [existing] = await db
        .select()
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.id, id), (0, drizzle_orm_1.eq)(schema_1.orders.type, "online"), (0, drizzle_orm_1.eq)(schema_1.orders.branch_id, branchId)))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Online order not found for this branch");
    if (existing.handled_by_cashier_id && existing.handled_by_cashier_id !== c.id) {
        throw new Errors_1.ConflictError("This online order is already being handled by another cashier");
    }
    const wasUnclaimed = !existing.handled_by_cashier_id;
    // Atomic conditional update to prevent two cashiers claiming the same order simultaneously
    const updateRes = await db
        .update(schema_1.orders)
        .set({
        status,
        reject_reason: reject_reason !== undefined ? reject_reason : existing.reject_reason,
        handled_by_cashier_id: c.id,
    })
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.id, id), (0, drizzle_orm_1.eq)(schema_1.orders.branch_id, branchId), (0, drizzle_orm_1.or)((0, drizzle_orm_1.isNull)(schema_1.orders.handled_by_cashier_id), (0, drizzle_orm_1.eq)(schema_1.orders.handled_by_cashier_id, c.id))));
    const affected = Array.isArray(updateRes) && updateRes[0]?.affectedRows !== undefined
        ? Number(updateRes[0].affectedRows)
        : 1;
    if (affected === 0) {
        throw new Errors_1.ConflictError("This online order was just claimed by another cashier");
    }
    const [updated] = await db.select().from(schema_1.orders).where((0, drizzle_orm_1.eq)(schema_1.orders.id, id)).limit(1);
    const formatted = await (0, posOrders_1.formatPosOrder)(db, updated);
    const subdomain = req.subdomain || "";
    if (subdomain) {
        if (wasUnclaimed) {
            (0, socket_1.emitBranchOnlineOrderClaimed)(subdomain, branchId, {
                orderId: updated.id,
                handledByCashierId: c.id,
                status: updated.status,
            });
        }
        (0, socket_1.emitBranchOnlineOrderUpdated)(subdomain, branchId, formatted);
        (0, socket_1.emitOrderUpdated)(subdomain, formatted);
    }
    return (0, response_1.SuccessResponse)(res, { order: formatted }, 200);
}
