"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDashboardStats = getDashboardStats;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const EXCLUDED_ORDER_STATUSES = ["canceled", "faild", "returned"];
const ALL_ORDER_STATUSES = [
    "pending",
    "approve",
    "reject",
    "faild",
    "canceled",
    "returned",
    "out_for_deliver",
    "delivered",
];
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
function resolveDateRange(req) {
    const now = new Date();
    const rawFrom = typeof req.query.from === "string" ? req.query.from.trim() : "";
    const rawTo = typeof req.query.to === "string" ? req.query.to.trim() : "";
    const fromDate = rawFrom
        ? parseDateBound(rawFrom, "start")
        : new Date(Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0, 0));
    const toDate = rawTo ? parseDateBound(rawTo, "end") : now;
    if (fromDate > toDate) {
        throw new Errors_1.BadRequest("'from' date cannot be greater than 'to' date");
    }
    return { fromDate, toDate };
}
async function getDashboardStats(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { fromDate, toDate } = resolveDateRange(req);
    const dateFilter = (0, drizzle_orm_1.and)((0, drizzle_orm_1.gte)(schema_1.orders.createdAt, fromDate), (0, drizzle_orm_1.lte)(schema_1.orders.createdAt, toDate));
    const validOrdersFilter = (0, drizzle_orm_1.and)(dateFilter, (0, drizzle_orm_1.notInArray)(schema_1.orders.status, [...EXCLUDED_ORDER_STATUSES]));
    // 1. Order counts per status
    const statusRows = await db
        .select({
        status: schema_1.orders.status,
        count: (0, drizzle_orm_1.sql) `COUNT(*)`,
    })
        .from(schema_1.orders)
        .where(dateFilter)
        .groupBy(schema_1.orders.status);
    const ordersByStatus = {
        pending: 0,
        approve: 0,
        reject: 0,
        faild: 0,
        canceled: 0,
        returned: 0,
        out_for_deliver: 0,
        delivered: 0,
    };
    for (const row of statusRows) {
        if (row.status in ordersByStatus) {
            ordersByStatus[row.status] = Number(row.count || 0);
        }
    }
    // 2. Monthly final_price for orders != canceled, faild, returned
    const monthExpr = (0, drizzle_orm_1.sql) `DATE_FORMAT(${schema_1.orders.createdAt}, '%Y-%m')`;
    const monthlyRevenueRows = await db
        .select({
        month: monthExpr,
        final_price: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.final_price}), 0)`,
    })
        .from(schema_1.orders)
        .where(validOrdersFilter)
        .groupBy(monthExpr)
        .orderBy(monthExpr);
    const monthlyRevenue = monthlyRevenueRows.map((row) => ({
        month: row.month,
        final_price: Number(Number(row.final_price || 0).toFixed(2)),
    }));
    // 3. Top 5 best-selling products within date range (excluding canceled, faild, returned)
    const totalSoldExpr = (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orderItems.quantity}), 0)`;
    const topProductRows = await db
        .select({
        product_id: schema_1.products.id,
        name: schema_1.products.name,
        image: schema_1.products.image,
        price: schema_1.products.price,
        total_sold: totalSoldExpr,
        total_revenue: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orderItems.final_price}), 0)`,
    })
        .from(schema_1.orderItems)
        .innerJoin(schema_1.orders, (0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, schema_1.orders.id))
        .innerJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.orderItems.product_id, schema_1.products.id))
        .where(validOrdersFilter)
        .groupBy(schema_1.products.id, schema_1.products.name, schema_1.products.image, schema_1.products.price)
        .orderBy((0, drizzle_orm_1.desc)(totalSoldExpr))
        .limit(5);
    const topProducts = topProductRows.map((row) => ({
        id: row.product_id,
        name: (0, localization_1.getLocalizedText)(row.name, lang),
        image: row.image,
        price: Number(Number(row.price || 0).toFixed(2)),
        total_sold: Number(row.total_sold || 0),
        total_revenue: Number(Number(row.total_revenue || 0).toFixed(2)),
    }));
    // 4. Top purchasing customers (highest to lowest) where order != canceled, faild, returned
    const totalSpentExpr = (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.final_price}), 0)`;
    const totalOrdersExpr = (0, drizzle_orm_1.sql) `COUNT(${schema_1.orders.id})`;
    const topCustomerRows = await db
        .select({
        id: schema_1.customers.id,
        name: schema_1.customers.name,
        phone: schema_1.customers.phone,
        email: schema_1.customers.email,
        image: schema_1.customers.image,
        total_orders: totalOrdersExpr,
        total_spent: totalSpentExpr,
    })
        .from(schema_1.orders)
        .innerJoin(schema_1.customers, (0, drizzle_orm_1.eq)(schema_1.orders.customer_id, schema_1.customers.id))
        .where(validOrdersFilter)
        .groupBy(schema_1.customers.id, schema_1.customers.name, schema_1.customers.phone, schema_1.customers.email, schema_1.customers.image)
        .orderBy((0, drizzle_orm_1.desc)(totalSpentExpr), (0, drizzle_orm_1.desc)(totalOrdersExpr))
        .limit(10);
    const topCustomers = topCustomerRows.map((row) => ({
        id: row.id,
        name: row.name,
        phone: row.phone,
        email: row.email,
        image: row.image,
        total_orders: Number(row.total_orders || 0),
        total_spent: Number(Number(row.total_spent || 0).toFixed(2)),
    }));
    // 5. Total counts for categories, products, and brands
    const [[categoriesCountRow], [productsCountRow], [brandsCountRow]] = await Promise.all([
        db.select({ total: (0, drizzle_orm_1.sql) `COUNT(*)` }).from(schema_1.categories),
        db.select({ total: (0, drizzle_orm_1.sql) `COUNT(*)` }).from(schema_1.products),
        db.select({ total: (0, drizzle_orm_1.sql) `COUNT(*)` }).from(schema_1.brands),
    ]);
    return (0, response_1.SuccessResponse)(res, {
        filter: {
            from: fromDate.toISOString(),
            to: toDate.toISOString(),
        },
        counts: {
            categories: Number(categoriesCountRow?.total || 0),
            products: Number(productsCountRow?.total || 0),
            brands: Number(brandsCountRow?.total || 0),
        },
        orders_by_status: ordersByStatus,
        monthly_revenue: monthlyRevenue,
        top_products: topProducts,
        top_customers: topCustomers,
    });
}
