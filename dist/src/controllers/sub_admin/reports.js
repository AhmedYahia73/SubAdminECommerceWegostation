"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSalesProductReport = getSalesProductReport;
exports.getReportCategoriesSelection = getReportCategoriesSelection;
exports.getSalesProductVariantsReport = getSalesProductVariantsReport;
exports.getPaymentMethodSalesReport = getPaymentMethodSalesReport;
exports.getSalesReport = getSalesReport;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pagination_1 = require("../../utils/pagination");
const EXCLUDED_ORDER_STATUSES = ["canceled", "faild", "returned"];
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
function resolveOptionalDateConditions(req) {
    const rawFrom = typeof req.query.from === "string" ? req.query.from.trim() : "";
    const rawTo = typeof req.query.to === "string" ? req.query.to.trim() : "";
    const fromDate = rawFrom ? parseDateBound(rawFrom, "start") : undefined;
    const toDate = rawTo ? parseDateBound(rawTo, "end") : undefined;
    if (fromDate && toDate && fromDate > toDate) {
        throw new Errors_1.BadRequest("'from' date cannot be greater than 'to' date");
    }
    const conditions = [];
    if (fromDate) {
        conditions.push((0, drizzle_orm_1.gte)(schema_1.orders.createdAt, fromDate));
    }
    if (toDate) {
        conditions.push((0, drizzle_orm_1.lte)(schema_1.orders.createdAt, toDate));
    }
    return conditions;
}
// 1. Sales product report (grouped by product, filterable by category_id, from, to, order_quantity, order_price)
async function getSalesProductReport(req, res) {
    const db = req.db;
    const lang = String(req.query.lang).trim();
    const categoryId = typeof req.query.category_id === "string" ? req.query.category_id.trim() : "";
    const orderQuantity = req.query.order_quantity;
    const orderPrice = req.query.order_price;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const conditions = [
        (0, drizzle_orm_1.notInArray)(schema_1.orders.status, [...EXCLUDED_ORDER_STATUSES]),
        ...resolveOptionalDateConditions(req),
    ];
    if (categoryId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.products.category_id, categoryId));
    }
    const whereClause = (0, drizzle_orm_1.and)(...conditions);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `COUNT(DISTINCT ${schema_1.products.id})` })
        .from(schema_1.orderItems)
        .innerJoin(schema_1.orders, (0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, schema_1.orders.id))
        .innerJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.orderItems.product_id, schema_1.products.id))
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const sumQuantityExpr = (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orderItems.quantity}), 0)`;
    const sumPriceExpr = (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orderItems.final_price}), 0)`;
    const orderByClauses = [];
    if (orderQuantity === "asc") {
        orderByClauses.push((0, drizzle_orm_1.asc)(sumQuantityExpr));
    }
    else if (orderQuantity === "desc") {
        orderByClauses.push((0, drizzle_orm_1.desc)(sumQuantityExpr));
    }
    if (orderPrice === "asc") {
        orderByClauses.push((0, drizzle_orm_1.asc)(sumPriceExpr));
    }
    else if (orderPrice === "desc") {
        orderByClauses.push((0, drizzle_orm_1.desc)(sumPriceExpr));
    }
    if (orderByClauses.length === 0) {
        orderByClauses.push((0, drizzle_orm_1.desc)(sumQuantityExpr));
    }
    const rows = await db
        .select({
        product_id: schema_1.products.id,
        product_name: schema_1.products.name,
        category_name: schema_1.categories.name,
        sum_quantity: sumQuantityExpr,
        sum_price: sumPriceExpr,
    })
        .from(schema_1.orderItems)
        .innerJoin(schema_1.orders, (0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, schema_1.orders.id))
        .innerJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.orderItems.product_id, schema_1.products.id))
        .leftJoin(schema_1.categories, (0, drizzle_orm_1.eq)(schema_1.products.category_id, schema_1.categories.id))
        .where(whereClause)
        .groupBy(schema_1.products.id, schema_1.products.name, schema_1.categories.id, schema_1.categories.name)
        .orderBy(...orderByClauses)
        .limit(limit)
        .offset(offset);
    const salesProduct = rows.map((row) => ({
        product_id: row.product_id,
        product_name: (0, localization_1.getLocalizedText)(row.product_name, lang),
        category_name: (0, localization_1.getLocalizedText)(row.category_name, lang),
        sum_quantity: Number(row.sum_quantity || 0),
        sum_price: Number(Number(row.sum_price || 0).toFixed(2)),
    }));
    return (0, response_1.SuccessResponse)(res, {
        sales_product: salesProduct,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    });
}
// 2. Categories selection for reports (id & localized name)
async function getReportCategoriesSelection(req, res) {
    const db = req.db;
    const lang = String(req.query.lang).trim();
    const rows = await db
        .select({
        id: schema_1.categories.id,
        name: schema_1.categories.name,
    })
        .from(schema_1.categories);
    const formatted = rows.map((row) => ({
        id: row.id,
        name: (0, localization_1.getLocalizedText)(row.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { categories: formatted });
}
// 3. Sales product variants report (grouped by matching value_ids sets for a given product_id)
async function getSalesProductVariantsReport(req, res) {
    const db = req.db;
    const lang = String(req.query.lang).trim();
    const productId = String(req.query.product_id).trim();
    const [productRow] = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
    })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.eq)(schema_1.products.id, productId))
        .limit(1);
    if (!productRow) {
        throw new Errors_1.NotFound("Product not found");
    }
    const productName = (0, localization_1.getLocalizedText)(productRow.name, lang);
    const conditions = [
        (0, drizzle_orm_1.eq)(schema_1.orderItems.product_id, productId),
        (0, drizzle_orm_1.notInArray)(schema_1.orders.status, [...EXCLUDED_ORDER_STATUSES]),
        ...resolveOptionalDateConditions(req),
    ];
    const itemRows = await db
        .select({
        value_ids: schema_1.orderItems.value_ids,
        quantity: schema_1.orderItems.quantity,
        final_price: schema_1.orderItems.final_price,
    })
        .from(schema_1.orderItems)
        .innerJoin(schema_1.orders, (0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, schema_1.orders.id))
        .where((0, drizzle_orm_1.and)(...conditions));
    const groupMap = new Map();
    const allValueIdSet = new Set();
    for (const row of itemRows) {
        const parsed = (0, localization_1.parseJsonIfNeeded)(row.value_ids);
        const rawIds = Array.isArray(parsed) ? parsed.map(String) : [];
        const normalizedIds = [...rawIds].sort();
        const key = JSON.stringify(normalizedIds);
        for (const vid of normalizedIds) {
            allValueIdSet.add(vid);
        }
        const existing = groupMap.get(key);
        const qty = Number(row.quantity || 0);
        const price = Number(row.final_price || 0);
        if (existing) {
            existing.sum_quantity += qty;
            existing.sum_price += price;
        }
        else {
            groupMap.set(key, {
                valueIds: normalizedIds,
                sum_quantity: qty,
                sum_price: price,
            });
        }
    }
    const valueNameMap = new Map();
    const allValueIds = Array.from(allValueIdSet);
    if (allValueIds.length > 0) {
        const valueRows = await db
            .select({
            id: schema_1.values.id,
            name: schema_1.values.name,
        })
            .from(schema_1.values)
            .where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValueIds));
        for (const valRow of valueRows) {
            valueNameMap.set(valRow.id, (0, localization_1.getLocalizedText)(valRow.name, lang));
        }
    }
    const variants = Array.from(groupMap.values())
        .map((group) => ({
        product_name: productName,
        values: group.valueIds
            .map((vid) => valueNameMap.get(vid) ?? "")
            .filter((name) => name.length > 0),
        sum_quantity: group.sum_quantity,
        sum_price: Number(group.sum_price.toFixed(2)),
    }))
        .sort((a, b) => b.sum_quantity - a.sum_quantity);
    return (0, response_1.SuccessResponse)(res, { variants });
}
// 4. Payment method sales report (grouped by localized payment_method_id name or fallback payment_method)
async function getPaymentMethodSalesReport(req, res) {
    const db = req.db;
    const lang = String(req.query.lang).trim();
    const conditions = [
        (0, drizzle_orm_1.notInArray)(schema_1.orders.status, [...EXCLUDED_ORDER_STATUSES]),
        ...resolveOptionalDateConditions(req),
    ];
    const rows = await db
        .select({
        payment_method_id: schema_1.orders.payment_method_id,
        payment_method: schema_1.orders.payment_method,
        pm_name: schema_1.paymentMethods.name,
        sum_final_price: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.final_price}), 0)`,
    })
        .from(schema_1.orders)
        .leftJoin(schema_1.paymentMethods, (0, drizzle_orm_1.eq)(schema_1.orders.payment_method_id, schema_1.paymentMethods.id))
        .where((0, drizzle_orm_1.and)(...conditions))
        .groupBy(schema_1.orders.payment_method_id, schema_1.paymentMethods.name, schema_1.orders.payment_method);
    const totalsByMethodName = new Map();
    for (const row of rows) {
        const methodName = row.payment_method_id && row.pm_name
            ? (0, localization_1.getLocalizedText)(row.pm_name, lang)
            : row.payment_method;
        const amount = Number(row.sum_final_price || 0);
        totalsByMethodName.set(methodName, (totalsByMethodName.get(methodName) || 0) + amount);
    }
    const paymentMethodSales = Array.from(totalsByMethodName.entries())
        .map(([payment_method_name, total]) => ({
        payment_method_name,
        sum_final_price: Number(total.toFixed(2)),
    }))
        .sort((a, b) => b.sum_final_price - a.sum_final_price);
    return (0, response_1.SuccessResponse)(res, { payment_method_sales: paymentMethodSales });
}
// 5. Overall sales summary report (sum price, discount, tax, shiping_price, final_price)
async function getSalesReport(req, res) {
    const db = req.db;
    const conditions = [
        (0, drizzle_orm_1.notInArray)(schema_1.orders.status, [...EXCLUDED_ORDER_STATUSES]),
        ...resolveOptionalDateConditions(req),
    ];
    const [row] = await db
        .select({
        sum_price: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.price}), 0)`,
        sum_discount: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.discount}), 0)`,
        sum_tax: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.tax}), 0)`,
        sum_shiping_price: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.shiping_price}), 0)`,
        sum_final_price: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.final_price}), 0)`,
    })
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.and)(...conditions));
    return (0, response_1.SuccessResponse)(res, {
        sales: {
            sum_price: Number(Number(row?.sum_price || 0).toFixed(2)),
            sum_discount: Number(Number(row?.sum_discount || 0).toFixed(2)),
            sum_tax: Number(Number(row?.sum_tax || 0).toFixed(2)),
            sum_shiping_price: Number(Number(row?.sum_shiping_price || 0).toFixed(2)),
            sum_final_price: Number(Number(row?.sum_final_price || 0).toFixed(2)),
        },
    });
}
