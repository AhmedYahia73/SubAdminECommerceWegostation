"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUserRefund = createUserRefund;
exports.getUserRefunds = getUserRefunds;
exports.getUserRefundById = getUserRefundById;
const crypto_1 = __importDefault(require("crypto"));
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const pagination_1 = require("../../utils/pagination");
const refundService_1 = require("../../services/refundService");
function sameValueIds(a, b) {
    const arrA = Array.isArray(a) ? [...a].map(String).sort() : [];
    const arrB = [...b].map(String).sort();
    if (arrA.length !== arrB.length)
        return false;
    return arrA.every((val, idx) => val === arrB[idx]);
}
// 1. Create Refund Request (optionalAuth: sets customer_id & is_guest=false when authenticated, else is_guest=true)
async function createUserRefund(req, res) {
    const db = req.db;
    const isAuthenticated = Boolean(req.user?.id);
    const customerId = isAuthenticated ? req.user.id : null;
    const isGuest = !isAuthenticated;
    const { order_id, reasons, refundProduct: requestedItems } = req.body;
    if (customerId) {
        const [customer] = await db
            .select({ id: schema_1.customers.id })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.id, customerId))
            .limit(1);
        if (!customer)
            throw new Errors_1.NotFound("Customer not found");
    }
    const [order] = await db
        .select({
        id: schema_1.orders.id,
        customer_id: schema_1.orders.customer_id,
    })
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.eq)(schema_1.orders.id, order_id))
        .limit(1);
    if (!order)
        throw new Errors_1.NotFound("Order not found");
    if (customerId && order.customer_id !== customerId) {
        throw new Errors_1.ForbiddenError("You do not have permission to request a refund for this order");
    }
    const itemsInOrder = await db
        .select({
        id: schema_1.orderItems.id,
        product_id: schema_1.orderItems.product_id,
        bundle_id: schema_1.orderItems.bundle_id,
        value_ids: schema_1.orderItems.value_ids,
        quantity: schema_1.orderItems.quantity,
        final_price: schema_1.orderItems.final_price,
    })
        .from(schema_1.orderItems)
        .where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, order_id));
    if (itemsInOrder.length === 0) {
        throw new Errors_1.BadRequest("No items found for this order");
    }
    // Track already-refunded quantities (pending or approve) per order item so cumulative refunds cannot exceed ordered quantity
    const existingRefundItems = await db
        .select({
        product_id: schema_1.refundProducts.product_id,
        bundle_id: schema_1.refundProducts.bundle_id,
        values_ids: schema_1.refundProducts.values_ids,
        quantity: schema_1.refundProducts.quantity,
    })
        .from(schema_1.refundProducts)
        .innerJoin(schema_1.refunds, (0, drizzle_orm_1.eq)(schema_1.refundProducts.refund_id, schema_1.refunds.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.refunds.order_id, order_id), (0, drizzle_orm_1.ne)(schema_1.refunds.status, "reject")));
    const usedQtyByOrderItem = new Map();
    for (const existingItem of existingRefundItems) {
        const existingValues = Array.isArray(existingItem.values_ids) ? existingItem.values_ids : [];
        const matched = itemsInOrder.find((oi) => {
            if (existingItem.product_id) {
                return oi.product_id === existingItem.product_id && sameValueIds(oi.value_ids, existingValues);
            }
            if (existingItem.bundle_id) {
                return oi.bundle_id === existingItem.bundle_id && sameValueIds(oi.value_ids, existingValues);
            }
            return false;
        });
        if (matched) {
            usedQtyByOrderItem.set(matched.id, (usedQtyByOrderItem.get(matched.id) ?? 0) + existingItem.quantity);
        }
    }
    let totalFinalPrice = 0;
    for (const reqItem of requestedItems) {
        const reqValues = Array.isArray(reqItem.values_ids) ? reqItem.values_ids : [];
        const refundQty = reqItem.quantity ?? 1;
        const matchedOrderItem = itemsInOrder.find((oi) => {
            if (reqItem.product_id) {
                return oi.product_id === reqItem.product_id && sameValueIds(oi.value_ids, reqValues);
            }
            if (reqItem.bundle_id) {
                return oi.bundle_id === reqItem.bundle_id && sameValueIds(oi.value_ids, reqValues);
            }
            return false;
        });
        if (!matchedOrderItem) {
            throw new Errors_1.BadRequest("Requested product or bundle with the specified values was not found in this order");
        }
        const cumulativeQty = (usedQtyByOrderItem.get(matchedOrderItem.id) ?? 0) + refundQty;
        if (matchedOrderItem.quantity <= 0 || cumulativeQty > matchedOrderItem.quantity) {
            throw new Errors_1.BadRequest("Refund quantity cannot exceed ordered quantity");
        }
        usedQtyByOrderItem.set(matchedOrderItem.id, cumulativeQty);
        totalFinalPrice += (Number(matchedOrderItem.final_price) / matchedOrderItem.quantity) * refundQty;
    }
    const finalPriceStr = (Math.round(totalFinalPrice * 100) / 100).toFixed(2);
    const refundId = crypto_1.default.randomUUID();
    await db.insert(schema_1.refunds).values({
        id: refundId,
        order_id,
        customer_id: customerId,
        is_guest: isGuest,
        final_price: finalPriceStr,
        reasons: reasons.trim(),
        status: "pending",
    });
    await db.insert(schema_1.refundProducts).values(requestedItems.map((reqItem) => ({
        refund_id: refundId,
        product_id: reqItem.product_id ?? null,
        bundle_id: reqItem.bundle_id ?? null,
        values_ids: Array.isArray(reqItem.values_ids) ? reqItem.values_ids : [],
        quantity: reqItem.quantity ?? 1,
    })));
    return (0, response_1.SuccessResponse)(res, {
        message: "Refund request created successfully",
        refund: {
            id: refundId,
            order_id,
            customer_id: customerId,
            is_guest: isGuest,
            final_price: Number(finalPriceStr),
            reasons: reasons.trim(),
            status: "pending",
        },
    }, 201);
}
// 2. Fetch Customer Refunds (Paginated, same shape as sub_admin)
async function getUserRefunds(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const lang = typeof req.query.lang === "string" ? req.query.lang.trim() : undefined;
    const statusFilter = req.query.status;
    const orderId = typeof req.query.order_id === "string" ? req.query.order_id.trim() : "";
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const conditions = [(0, drizzle_orm_1.eq)(schema_1.refunds.customer_id, customerId)];
    if (statusFilter) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.refunds.status, statusFilter));
    }
    if (orderId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.refunds.order_id, orderId));
    }
    const whereClause = (0, drizzle_orm_1.and)(...conditions);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.refunds)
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
// 3. Get Single Customer Refund By ID
async function getUserRefundById(req, res) {
    const db = req.db;
    const customerId = req.user.id;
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
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.refunds.id, id), (0, drizzle_orm_1.eq)(schema_1.refunds.customer_id, customerId)))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Refund not found");
    const productsMap = await (0, refundService_1.fetchRefundProductsMap)(db, [row.id], lang);
    return (0, response_1.SuccessResponse)(res, {
        refund: (0, refundService_1.formatRefundRecord)(row, productsMap.get(row.id) ?? [], lang),
    }, 200);
}
