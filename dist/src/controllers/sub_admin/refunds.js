"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllRefunds = getAllRefunds;
exports.getRefundStatusCounts = getRefundStatusCounts;
exports.getRefundLists = getRefundLists;
exports.getRefundById = getRefundById;
exports.updateRefundStatus = updateRefundStatus;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const pagination_1 = require("../../utils/pagination");
const refundService_1 = require("../../services/refundService");
function parseDateBound(raw, bound) {
    const trimmed = raw.trim();
    const parsed = new Date(trimmed);
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        if (bound === "start") {
            parsed.setUTCHours(0, 0, 0, 0);
        }
        else {
            parsed.setUTCHours(23, 59, 59, 999);
        }
    }
    return parsed;
}
// 1. Fetch All Refunds (Paginated with optional filters)
async function getAllRefunds(req, res) {
    const db = req.db;
    const lang = typeof req.query.lang === "string" ? req.query.lang.trim() : undefined;
    const statusFilter = req.query.status;
    const dateFrom = typeof req.query.date_from === "string" ? req.query.date_from.trim() : "";
    const dateTo = typeof req.query.date_to === "string" ? req.query.date_to.trim() : "";
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const customerId = typeof req.query.customer_id === "string" ? req.query.customer_id.trim() : "";
    const orderId = typeof req.query.order_id === "string" ? req.query.order_id.trim() : "";
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const conditions = [];
    if (statusFilter) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.refunds.status, statusFilter));
    }
    if (dateFrom) {
        conditions.push((0, drizzle_orm_1.gte)(schema_1.refunds.createdAt, parseDateBound(dateFrom, "start")));
    }
    if (dateTo) {
        conditions.push((0, drizzle_orm_1.lte)(schema_1.refunds.createdAt, parseDateBound(dateTo, "end")));
    }
    if (customerId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.refunds.customer_id, customerId));
    }
    if (orderId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.refunds.order_id, orderId));
    }
    if (search) {
        const pattern = `%${search}%`;
        conditions.push((0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.orders.customer_name, pattern), (0, drizzle_orm_1.like)(schema_1.orders.customer_phone, pattern), (0, drizzle_orm_1.like)(schema_1.customers.name, pattern), (0, drizzle_orm_1.like)(schema_1.customers.phone, pattern), (0, drizzle_orm_1.sql) `CAST(${schema_1.orders.order_number} AS CHAR) LIKE ${pattern}`));
    }
    const whereClause = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.refunds)
        .innerJoin(schema_1.orders, (0, drizzle_orm_1.eq)(schema_1.refunds.order_id, schema_1.orders.id))
        .leftJoin(schema_1.customers, (0, drizzle_orm_1.eq)(schema_1.refunds.customer_id, schema_1.customers.id))
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select(refundService_1.refundBaseSelect)
        .from(schema_1.refunds)
        .innerJoin(schema_1.orders, (0, drizzle_orm_1.eq)(schema_1.refunds.order_id, schema_1.orders.id))
        .leftJoin(schema_1.customers, (0, drizzle_orm_1.eq)(schema_1.refunds.customer_id, schema_1.customers.id))
        .leftJoin(schema_1.addresses, (0, drizzle_orm_1.eq)(schema_1.orders.address_id, schema_1.addresses.id))
        .leftJoin(schema_1.cities, (0, drizzle_orm_1.eq)(schema_1.addresses.city_id, schema_1.cities.id))
        .leftJoin(schema_1.zones, (0, drizzle_orm_1.eq)(schema_1.addresses.zone_id, schema_1.zones.id))
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.refunds.createdAt))
        .limit(limit)
        .offset(offset);
    const refundIds = rows.map((r) => r.id);
    const productsMap = await (0, refundService_1.fetchRefundProductsMap)(db, refundIds, lang);
    const formatted = rows.map((row) => (0, refundService_1.formatRefundRecord)(row, productsMap.get(row.id) ?? [], lang));
    return (0, response_1.SuccessResponse)(res, {
        refunds: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 2. Get Refund Status Counts
async function getRefundStatusCounts(req, res) {
    const db = req.db;
    const rows = await db
        .select({
        status: schema_1.refunds.status,
        total: (0, drizzle_orm_1.sql) `count(*)`,
    })
        .from(schema_1.refunds)
        .groupBy(schema_1.refunds.status);
    const counts = {
        pending: 0,
        approve: 0,
        reject: 0,
    };
    for (const row of rows) {
        if (row.status in counts) {
            counts[row.status] = Number(row.total || 0);
        }
    }
    return (0, response_1.SuccessResponse)(res, { counts }, 200);
}
// 3. Unpaginated Relational Lists for Refunds
async function getRefundLists(req, res) {
    const db = req.db;
    const [ordersList, customersList] = await Promise.all([
        db
            .select({
            id: schema_1.orders.id,
            name: schema_1.orders.order_number,
        })
            .from(schema_1.orders),
        db
            .select({
            id: schema_1.customers.id,
            name: schema_1.customers.name,
            phone: schema_1.customers.phone,
        })
            .from(schema_1.customers),
    ]);
    return (0, response_1.SuccessResponse)(res, {
        orders: ordersList,
        customers: customersList,
    }, 200);
}
// 4. Get Refund By ID
async function getRefundById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = typeof req.query.lang === "string" ? req.query.lang.trim() : undefined;
    const [row] = await db
        .select(refundService_1.refundBaseSelect)
        .from(schema_1.refunds)
        .innerJoin(schema_1.orders, (0, drizzle_orm_1.eq)(schema_1.refunds.order_id, schema_1.orders.id))
        .leftJoin(schema_1.customers, (0, drizzle_orm_1.eq)(schema_1.refunds.customer_id, schema_1.customers.id))
        .leftJoin(schema_1.addresses, (0, drizzle_orm_1.eq)(schema_1.orders.address_id, schema_1.addresses.id))
        .leftJoin(schema_1.cities, (0, drizzle_orm_1.eq)(schema_1.addresses.city_id, schema_1.cities.id))
        .leftJoin(schema_1.zones, (0, drizzle_orm_1.eq)(schema_1.addresses.zone_id, schema_1.zones.id))
        .where((0, drizzle_orm_1.eq)(schema_1.refunds.id, id))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Refund not found");
    const productsMap = await (0, refundService_1.fetchRefundProductsMap)(db, [row.id], lang);
    return (0, response_1.SuccessResponse)(res, {
        refund: (0, refundService_1.formatRefundRecord)(row, productsMap.get(row.id) ?? [], lang),
    }, 200);
}
// 5. Update Refund Status (approve or reject; reject_reason required if reject)
async function updateRefundStatus(req, res) {
    const db = req.db;
    const { id } = req.params;
    const { status, reject_reason } = req.body;
    const trimmedReason = typeof reject_reason === "string" ? reject_reason.trim() : "";
    if (status === "reject" && !trimmedReason) {
        throw new Errors_1.BadRequest("reject_reason is required when status is reject");
    }
    const [existing] = await db
        .select({ id: schema_1.refunds.id, status: schema_1.refunds.status })
        .from(schema_1.refunds)
        .where((0, drizzle_orm_1.eq)(schema_1.refunds.id, id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Refund not found");
    const resolvedRejectReason = status === "reject" ? trimmedReason : null;
    await db
        .update(schema_1.refunds)
        .set({
        status,
        reject_reason: resolvedRejectReason,
    })
        .where((0, drizzle_orm_1.eq)(schema_1.refunds.id, id));
    return (0, response_1.SuccessResponse)(res, {
        message: "Refund status updated successfully",
        status,
        reject_reason: resolvedRejectReason,
    }, 200);
}
