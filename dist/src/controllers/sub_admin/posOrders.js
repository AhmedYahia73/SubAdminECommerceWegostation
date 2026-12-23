"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatPosOrder = formatPosOrder;
exports.listPosOrders = listPosOrders;
exports.getPosOrderStats = getPosOrderStats;
exports.getPosOrderById = getPosOrderById;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const variantService_1 = require("../../services/pos/variantService");
async function formatPosOrder(db, row) {
    const [itemsRows, pmRow, installmentRows, paymentRows] = await Promise.all([
        db.select().from(schema_1.orderItems).where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, row.id)),
        row.payment_method_id
            ? db
                .select({ id: schema_1.paymentMethods.id, name: schema_1.paymentMethods.name })
                .from(schema_1.paymentMethods)
                .where((0, drizzle_orm_1.eq)(schema_1.paymentMethods.id, row.payment_method_id))
                .limit(1)
            : Promise.resolve([]),
        db
            .select()
            .from(schema_1.orderInstallments)
            .where((0, drizzle_orm_1.eq)(schema_1.orderInstallments.order_id, row.id))
            .orderBy(schema_1.orderInstallments.month_number),
        db.select().from(schema_1.orderPayments).where((0, drizzle_orm_1.eq)(schema_1.orderPayments.order_id, row.id)),
    ]);
    const prodIds = Array.from(new Set(itemsRows.map((i) => i.product_id).filter(Boolean)));
    const [{ byVariantId }, prodRows] = await Promise.all([
        (0, variantService_1.resolveVariantsByProductIds)(db, prodIds),
        prodIds.length > 0
            ? db
                .select({ id: schema_1.products.id, name: schema_1.products.name })
                .from(schema_1.products)
                .where((0, drizzle_orm_1.inArray)(schema_1.products.id, prodIds))
            : Promise.resolve([]),
    ]);
    const prodMap = new Map(prodRows.map((p) => [p.id, (0, helpers_1.extractLocalizedName)(p.name).name]));
    const pm = pmRow[0];
    const installment = row.installment_months && installmentRows.length > 0
        ? {
            months: row.installment_months,
            downPayment: (0, helpers_1.toNum)(row.installment_down_payment, 0),
            interestRate: (0, helpers_1.toNum)(row.installment_interest_rate, 0),
            interestAmount: (0, helpers_1.toNum)(row.interest_amount, 0),
            schedule: installmentRows.map((inst) => ({
                id: inst.id,
                month: inst.month_number,
                amount: (0, helpers_1.toNum)(inst.amount, 0),
                paidAmount: (0, helpers_1.toNum)(inst.paid_amount, 0),
                dueDate: inst.due_date,
                status: inst.status,
                paidAt: inst.paid_at ?? null,
            })),
        }
        : null;
    return {
        id: row.id,
        order_number: row.order_number,
        type: row.type,
        price: (0, helpers_1.toNum)(row.price, 0),
        discount: (0, helpers_1.toNum)(row.discount, 0),
        tax: (0, helpers_1.toNum)(row.tax, 0),
        final_price: (0, helpers_1.toNum)(row.final_price, 0),
        interestAmount: (0, helpers_1.toNum)(row.interest_amount, 0),
        customerId: row.customer_id ?? null,
        paymentStatus: row.payment_status,
        paidAmount: (0, helpers_1.toNum)(row.paid_amount, 0),
        dueAmount: (0, helpers_1.toNum)(row.due_amount, 0),
        installment,
        payments: paymentRows.map((p) => ({
            id: p.id,
            financialAccountId: p.financial_account_id,
            method: p.method,
            amount: (0, helpers_1.toNum)(p.amount, 0),
            isDuePayment: Boolean(p.is_due_payment),
            createdAt: p.createdAt,
        })),
        payment_method: row.payment_method,
        payment_method_details: pm
            ? { id: pm.id, name: (0, helpers_1.extractLocalizedName)(pm.name).name }
            : null,
        products: itemsRows.map((i) => ({
            id: i.product_id,
            orderItemId: i.id,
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
        handledByCashierId: row.handled_by_cashier_id ?? null,
    };
}
function buildPosOrderConditions(req) {
    const { search } = (0, helpers_1.getListPagination)(req);
    const rawFrom = req.query.startTime ?? req.query.dateFrom;
    const rawTo = req.query.endTime ?? req.query.dateTo;
    const { start, end } = (0, helpers_1.parseDateRange)(rawFrom, rawTo);
    const conditions = [(0, drizzle_orm_1.eq)(schema_1.orders.type, "pos")];
    if (start)
        conditions.push((0, drizzle_orm_1.gte)(schema_1.orders.createdAt, start));
    if (end)
        conditions.push((0, drizzle_orm_1.lte)(schema_1.orders.createdAt, end));
    if (req.query.cashierShiftId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.cashier_shift_id, String(req.query.cashierShiftId)));
    }
    if (req.query.shiftId) {
        // Section 19.1: shiftId in /orders/pos filters by worked-shift id
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.cashier_shift_id, String(req.query.shiftId)));
    }
    if (req.query.cashierId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.cashier_id, String(req.query.cashierId)));
    if (req.query.pointOfSaleId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.point_of_sale_id, String(req.query.pointOfSaleId)));
    }
    if (req.query.branchId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.branch_id, String(req.query.branchId)));
    if (req.query.paymentMethodId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.payment_method_id, String(req.query.paymentMethodId)));
    }
    if (req.query.status)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.status, String(req.query.status)));
    if (search)
        conditions.push((0, drizzle_orm_1.like)(schema_1.orders.order_number, `%${search}%`));
    return (0, drizzle_orm_1.and)(...conditions);
}
async function listPosOrders(req, res) {
    const db = req.db;
    const { page, limit, offset } = (0, helpers_1.getListPagination)(req);
    const whereClause = buildPosOrderConditions(req);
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
    const pmIds = Array.from(new Set(rows.map((r) => r.payment_method_id).filter(Boolean)));
    const pmRows = pmIds.length > 0
        ? await db
            .select({ id: schema_1.paymentMethods.id, name: schema_1.paymentMethods.name })
            .from(schema_1.paymentMethods)
            .where((0, drizzle_orm_1.inArray)(schema_1.paymentMethods.id, pmIds))
        : [];
    const pmMap = new Map(pmRows.map((p) => [p.id, (0, helpers_1.extractLocalizedName)(p.name).name]));
    const summaryOrders = rows.map((row) => ({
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
        payment_method_details: row.payment_method_id
            ? { id: row.payment_method_id, name: pmMap.get(row.payment_method_id) ?? row.payment_method }
            : null,
        status: row.status,
        branchId: row.branch_id ?? null,
        branchName: row.branch_name ?? null,
        pointOfSaleId: row.point_of_sale_id ?? null,
        pointOfSaleName: row.point_of_sale_name ?? null,
        cashierName: row.cashier_name ?? null,
        createdAt: row.createdAt,
    }));
    return (0, response_1.SuccessResponse)(res, { orders: summaryOrders, page, limit, total: Number(countRow?.total || 0) }, 200);
}
async function getPosOrderStats(req, res) {
    const db = req.db;
    const whereClause = buildPosOrderConditions(req);
    const [agg] = await db
        .select({
        totalOrders: (0, drizzle_orm_1.sql) `COUNT(*)`,
        // totalSales includes final_price + interest_amount (covers unpaid due & installment interest)
        totalSales: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.final_price} + ${schema_1.orders.interest_amount}), 0)`,
        // totalPaid includes all actual payments collected (full + installment down payments + later due/installment payments)
        totalPaid: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.paid_amount}), 0)`,
        totalDiscount: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.discount}), 0)`,
        totalTax: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.tax}), 0)`,
    })
        .from(schema_1.orders)
        .where(whereClause);
    return (0, response_1.SuccessResponse)(res, {
        totalSales: (0, helpers_1.round2)((0, helpers_1.toNum)(agg?.totalSales, 0)),
        totalPaid: (0, helpers_1.round2)((0, helpers_1.toNum)(agg?.totalPaid, 0)),
        totalOrders: Number(agg?.totalOrders || 0),
        totalDiscount: (0, helpers_1.round2)((0, helpers_1.toNum)(agg?.totalDiscount, 0)),
        totalTax: (0, helpers_1.round2)((0, helpers_1.toNum)(agg?.totalTax, 0)),
    }, 200);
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
