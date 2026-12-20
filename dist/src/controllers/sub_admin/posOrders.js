"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listPosOrders = listPosOrders;
exports.getPosOrderById = getPosOrderById;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const variantService_1 = require("../../services/pos/variantService");
async function formatPosOrder(db, row) {
    const [itemsRows, pmRow] = await Promise.all([
        db.select().from(schema_1.orderItems).where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, row.id)),
        row.payment_method_id
            ? db
                .select({ id: schema_1.paymentMethods.id, name: schema_1.paymentMethods.name })
                .from(schema_1.paymentMethods)
                .where((0, drizzle_orm_1.eq)(schema_1.paymentMethods.id, row.payment_method_id))
                .limit(1)
            : Promise.resolve([]),
    ]);
    const prodIds = Array.from(new Set(itemsRows.map((i) => i.product_id).filter(Boolean)));
    const [{ byVariantId }, prodRows] = await Promise.all([
        (0, variantService_1.resolveVariantsByProductIds)(db, prodIds),
        prodIds.length > 0
            ? db.select({ id: schema_1.products.id, name: schema_1.products.name }).from(schema_1.products).where((0, drizzle_orm_1.inArray)(schema_1.products.id, prodIds))
            : Promise.resolve([]),
    ]);
    const prodMap = new Map(prodRows.map((p) => [p.id, (0, helpers_1.extractLocalizedName)(p.name).name]));
    const pm = pmRow[0];
    return {
        id: row.id,
        order_number: row.order_number,
        type: row.type,
        price: (0, helpers_1.toNum)(row.price, 0),
        discount: (0, helpers_1.toNum)(row.discount, 0),
        tax: (0, helpers_1.toNum)(row.tax, 0),
        final_price: (0, helpers_1.toNum)(row.final_price, 0),
        payment_method: row.payment_method,
        payment_method_details: pm
            ? { id: pm.id, name: (0, helpers_1.extractLocalizedName)(pm.name).name }
            : null,
        products: itemsRows.map((i) => ({
            id: i.product_id,
            name: i.product_id ? (prodMap.get(i.product_id) ?? "") : "",
            price: (0, helpers_1.toNum)(i.price, 0),
            discount: (0, helpers_1.toNum)(i.discount, 0),
            tax: (0, helpers_1.toNum)(i.tax, 0),
            final_price: (0, helpers_1.toNum)(i.final_price, 0),
            quantity: (0, helpers_1.toNum)(i.quantity, 0),
            productValueId: i.product_value_id ?? null,
            attributes: i.product_value_id ? (byVariantId.get(i.product_value_id)?.attributes ?? []) : [],
        })),
        reject_reason: row.reject_reason ?? null,
        shiping: row.shiping ?? null,
        shiping_price: (0, helpers_1.toNum)(row.shiping_price, 0),
        shiping_status: row.shiping_status ?? null,
        shipping_tracking_number: row.shipping_tracking_number ?? null,
        status: row.status,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        branchId: row.branch_id ?? null,
        branchName: row.branch_name ?? null,
        pointOfSaleId: row.point_of_sale_id ?? null,
        pointOfSaleName: row.point_of_sale_name ?? null,
        cashierId: row.cashier_id ?? null,
        cashierName: row.cashier_name ?? null,
        cashierShiftId: row.cashier_shift_id ?? null,
        shiftId: row.shift_id ?? null,
        shiftName: row.shift_name ?? null,
    };
}
async function listPosOrders(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.dateFrom, req.query.dateTo);
    const conditions = [(0, drizzle_orm_1.eq)(schema_1.orders.type, "pos")];
    if (start)
        conditions.push((0, drizzle_orm_1.gte)(schema_1.orders.createdAt, start));
    if (end)
        conditions.push((0, drizzle_orm_1.lte)(schema_1.orders.createdAt, end));
    if (req.query.cashierShiftId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.cashier_shift_id, String(req.query.cashierShiftId)));
    if (req.query.shiftId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.shift_id, String(req.query.shiftId)));
    if (req.query.cashierId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.cashier_id, String(req.query.cashierId)));
    if (req.query.pointOfSaleId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.point_of_sale_id, String(req.query.pointOfSaleId)));
    if (req.query.branchId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.branch_id, String(req.query.branchId)));
    if (req.query.status)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.status, String(req.query.status)));
    if (search)
        conditions.push((0, drizzle_orm_1.like)(schema_1.orders.order_number, `%${search}%`));
    const whereClause = (0, drizzle_orm_1.and)(...conditions);
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.orders)
        .where(whereClause);
    const rows = await db
        .select()
        .from(schema_1.orders)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.orders.createdAt))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map((r) => formatPosOrder(db, r)));
    return (0, response_1.SuccessResponse)(res, { orders: items, page, limit, total: Number(countRow?.total || 0) }, 200);
}
async function getPosOrderById(req, res) {
    const [row] = await req.db
        .select()
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.id, req.params.id), (0, drizzle_orm_1.eq)(schema_1.orders.type, "pos")))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Order not found");
    return (0, response_1.SuccessResponse)(res, { order: await formatPosOrder(req.db, row) }, 200);
}
