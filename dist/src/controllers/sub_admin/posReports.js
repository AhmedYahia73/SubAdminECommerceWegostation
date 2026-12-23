"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPosProductsReport = getPosProductsReport;
exports.getPosFinancialReport = getPosFinancialReport;
exports.getPosReturnsReport = getPosReturnsReport;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const variantService_1 = require("../../services/pos/variantService");
const localization_1 = require("../../utils/localization");
/**
 * Section 20: GET /api/sub_admin/reports/products
 * Sold count & totalPrice on POS orders in the date range, minus returns in that range.
 */
async function getPosProductsReport(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.from, req.query.to);
    const categoryId = typeof req.query.categoryId === "string" ? req.query.categoryId.trim() : "";
    const saleConds = [(0, drizzle_orm_1.eq)(schema_1.orders.type, "pos")];
    if (start)
        saleConds.push((0, drizzle_orm_1.gte)(schema_1.orders.createdAt, start));
    if (end)
        saleConds.push((0, drizzle_orm_1.lte)(schema_1.orders.createdAt, end));
    if (categoryId)
        saleConds.push((0, drizzle_orm_1.eq)(schema_1.products.category_id, categoryId));
    const soldRows = await db
        .select({
        productId: schema_1.products.id,
        productName: schema_1.products.name,
        categoryId: schema_1.categories.id,
        categoryName: schema_1.categories.name,
        soldQty: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orderItems.quantity}), 0)`,
        soldTotal: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orderItems.final_price}), 0)`,
    })
        .from(schema_1.orderItems)
        .innerJoin(schema_1.orders, (0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, schema_1.orders.id))
        .innerJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.orderItems.product_id, schema_1.products.id))
        .leftJoin(schema_1.categories, (0, drizzle_orm_1.eq)(schema_1.products.category_id, schema_1.categories.id))
        .where((0, drizzle_orm_1.and)(...saleConds))
        .groupBy(schema_1.products.id, schema_1.products.name, schema_1.categories.id, schema_1.categories.name);
    const retConds = [];
    if (start)
        retConds.push((0, drizzle_orm_1.gte)(schema_1.posReturns.createdAt, start));
    if (end)
        retConds.push((0, drizzle_orm_1.lte)(schema_1.posReturns.createdAt, end));
    const returnedRows = await db
        .select({
        productId: schema_1.posReturnLines.product_id,
        returnedQty: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.posReturnLines.quantity}), 0)`,
        returnedTotal: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.posReturnLines.amount}), 0)`,
    })
        .from(schema_1.posReturnLines)
        .innerJoin(schema_1.posReturns, (0, drizzle_orm_1.eq)(schema_1.posReturnLines.return_id, schema_1.posReturns.id))
        .where(retConds.length > 0 ? (0, drizzle_orm_1.and)(...retConds) : undefined)
        .groupBy(schema_1.posReturnLines.product_id);
    const retMap = new Map(returnedRows.map((r) => [
        r.productId,
        { qty: (0, helpers_1.toNum)(r.returnedQty, 0), total: (0, helpers_1.toNum)(r.returnedTotal, 0) },
    ]));
    const searchLower = search.toLowerCase();
    const combined = soldRows
        .map((r) => {
        const name = (0, localization_1.getLocalizedText)(r.productName, lang) || (0, helpers_1.extractLocalizedName)(r.productName).name;
        const catName = r.categoryName
            ? (0, localization_1.getLocalizedText)(r.categoryName, lang) || (0, helpers_1.extractLocalizedName)(r.categoryName).name
            : null;
        const ret = retMap.get(r.productId) ?? { qty: 0, total: 0 };
        const soldCount = (0, helpers_1.round2)(Math.max(0, (0, helpers_1.toNum)(r.soldQty, 0) - ret.qty));
        const totalPrice = (0, helpers_1.round2)(Math.max(0, (0, helpers_1.toNum)(r.soldTotal, 0) - ret.total));
        const averagePrice = soldCount > 0 ? (0, helpers_1.round2)(totalPrice / soldCount) : 0;
        return {
            productId: r.productId,
            name,
            category: r.categoryId ? { id: r.categoryId, name: catName ?? "" } : null,
            soldCount,
            totalPrice,
            averagePrice,
        };
    })
        .filter((item) => {
        if (!searchLower)
            return true;
        return (item.name.toLowerCase().includes(searchLower) ||
            (item.category?.name.toLowerCase().includes(searchLower) ?? false));
    })
        .sort((a, b) => b.totalPrice - a.totalPrice);
    const total = combined.length;
    const items = combined.slice(offset, offset + limit);
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total }, 200);
}
/**
 * Section 21: GET /api/sub_admin/reports/financial
 */
async function getPosFinancialReport(req, res) {
    const db = req.db;
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.startDate, req.query.endDate);
    const accounts = await db.select().from(schema_1.financialAccounts);
    const payConds = [];
    if (start)
        payConds.push((0, drizzle_orm_1.gte)(schema_1.orderPayments.createdAt, start));
    if (end)
        payConds.push((0, drizzle_orm_1.lte)(schema_1.orderPayments.createdAt, end));
    const expConds = [];
    if (start)
        expConds.push((0, drizzle_orm_1.gte)(schema_1.expenses.createdAt, start));
    if (end)
        expConds.push((0, drizzle_orm_1.lte)(schema_1.expenses.createdAt, end));
    const retConds = [];
    if (start)
        retConds.push((0, drizzle_orm_1.gte)(schema_1.posReturns.createdAt, start));
    if (end)
        retConds.push((0, drizzle_orm_1.lte)(schema_1.posReturns.createdAt, end));
    const [revRows, expRows, retRows] = await Promise.all([
        db
            .select({
            accountId: schema_1.orderPayments.financial_account_id,
            total: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orderPayments.amount}), 0)`,
            cnt: (0, drizzle_orm_1.sql) `COUNT(*)`,
        })
            .from(schema_1.orderPayments)
            .where(payConds.length > 0 ? (0, drizzle_orm_1.and)(...payConds) : undefined)
            .groupBy(schema_1.orderPayments.financial_account_id),
        db
            .select({
            accountId: schema_1.expenses.financial_account_id,
            total: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.expenses.amount}), 0)`,
            cnt: (0, drizzle_orm_1.sql) `COUNT(*)`,
        })
            .from(schema_1.expenses)
            .where(expConds.length > 0 ? (0, drizzle_orm_1.and)(...expConds) : undefined)
            .groupBy(schema_1.expenses.financial_account_id),
        db
            .select({
            accountId: schema_1.posReturns.financial_account_id,
            total: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.posReturns.refunded_amount}), 0)`,
            cnt: (0, drizzle_orm_1.sql) `COUNT(*)`,
        })
            .from(schema_1.posReturns)
            .where(retConds.length > 0 ? (0, drizzle_orm_1.and)(...retConds) : undefined)
            .groupBy(schema_1.posReturns.financial_account_id),
    ]);
    const revMap = new Map(revRows.map((r) => [r.accountId, { total: (0, helpers_1.toNum)(r.total, 0), cnt: Number(r.cnt || 0) }]));
    const expMap = new Map(expRows.map((r) => [r.accountId, { total: (0, helpers_1.toNum)(r.total, 0), cnt: Number(r.cnt || 0) }]));
    const retMap = new Map(retRows.map((r) => [r.accountId, { total: (0, helpers_1.toNum)(r.total, 0), cnt: Number(r.cnt || 0) }]));
    let transactionCount = 0;
    let totalBalance = 0;
    const formattedAccounts = accounts.map((acc) => {
        const rev = revMap.get(acc.id) ?? { total: 0, cnt: 0 };
        const exp = expMap.get(acc.id) ?? { total: 0, cnt: 0 };
        const ret = retMap.get(acc.id) ?? { total: 0, cnt: 0 };
        const bal = (0, helpers_1.round2)((0, helpers_1.toNum)(acc.balance, 0));
        totalBalance = (0, helpers_1.round2)(totalBalance + bal);
        transactionCount += rev.cnt + exp.cnt + ret.cnt;
        return {
            id: acc.id,
            name: acc.name,
            nameAr: acc.name_ar,
            balance: bal,
            revenue: (0, helpers_1.round2)(rev.total),
            expenses: (0, helpers_1.round2)(exp.total),
            returns: (0, helpers_1.round2)(ret.total),
        };
    });
    return (0, response_1.SuccessResponse)(res, {
        transactionCount,
        totalBalance,
        accounts: formattedAccounts,
    }, 200);
}
/**
 * Section 22: GET /api/sub_admin/reports/returns
 */
async function getPosReturnsReport(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset } = (0, helpers_1.getListPagination)(req);
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.startDate, req.query.endDate);
    const branchId = typeof req.query.branchId === "string" ? req.query.branchId.trim() : "";
    const conds = [];
    if (start)
        conds.push((0, drizzle_orm_1.gte)(schema_1.posReturns.createdAt, start));
    if (end)
        conds.push((0, drizzle_orm_1.lte)(schema_1.posReturns.createdAt, end));
    if (branchId)
        conds.push((0, drizzle_orm_1.eq)(schema_1.posReturns.branch_id, branchId));
    const whereClause = conds.length > 0 ? (0, drizzle_orm_1.and)(...conds) : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.posReturns)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const retRows = await db
        .select()
        .from(schema_1.posReturns)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.posReturns.createdAt))
        .limit(limit)
        .offset(offset);
    if (retRows.length === 0) {
        return (0, response_1.SuccessResponse)(res, { items: [], page, limit, total }, 200);
    }
    const retIds = retRows.map((r) => r.id);
    const branchIds = Array.from(new Set(retRows.map((r) => r.branch_id)));
    const accIds = Array.from(new Set(retRows.map((r) => r.financial_account_id)));
    const [linesRows, branchRows, accRows] = await Promise.all([
        db.select().from(schema_1.posReturnLines).where((0, drizzle_orm_1.inArray)(schema_1.posReturnLines.return_id, retIds)),
        db.select().from(schema_1.branches).where((0, drizzle_orm_1.inArray)(schema_1.branches.id, branchIds)),
        db.select().from(schema_1.financialAccounts).where((0, drizzle_orm_1.inArray)(schema_1.financialAccounts.id, accIds)),
    ]);
    const prodIds = Array.from(new Set(linesRows.map((l) => l.product_id)));
    const [{ byVariantId }, prodRows] = await Promise.all([
        (0, variantService_1.resolveVariantsByProductIds)(db, prodIds),
        prodIds.length > 0
            ? db.select({ id: schema_1.products.id, name: schema_1.products.name }).from(schema_1.products).where((0, drizzle_orm_1.inArray)(schema_1.products.id, prodIds))
            : Promise.resolve([]),
    ]);
    const branchMap = new Map(branchRows.map((b) => [b.id, b]));
    const accMap = new Map(accRows.map((a) => [a.id, a]));
    const prodMap = new Map(prodRows.map((p) => [p.id, (0, localization_1.getLocalizedText)(p.name, lang) || (0, helpers_1.extractLocalizedName)(p.name).name]));
    const linesByReturn = new Map();
    for (const l of linesRows) {
        const arr = linesByReturn.get(l.return_id) ?? [];
        arr.push(l);
        linesByReturn.set(l.return_id, arr);
    }
    const items = retRows.map((r) => {
        const b = branchMap.get(r.branch_id);
        const a = accMap.get(r.financial_account_id);
        const rLines = linesByReturn.get(r.id) ?? [];
        return {
            id: r.id,
            branch: b ? { id: b.id, name: b.name } : { id: r.branch_id, name: "" },
            amount: (0, helpers_1.toNum)(r.refunded_amount, 0),
            totalAmount: (0, helpers_1.toNum)(r.total_amount, 0),
            dueDeductedAmount: (0, helpers_1.toNum)(r.due_deducted_amount, 0),
            financialAccount: a
                ? { id: a.id, name: a.name, nameAr: a.name_ar }
                : { id: r.financial_account_id, name: "", nameAr: "" },
            date: r.createdAt instanceof Date ? r.createdAt.toISOString().slice(0, 10) : String(r.createdAt).slice(0, 10),
            orderReference: r.order_number,
            products: rLines.map((l) => ({
                productId: l.product_id,
                name: prodMap.get(l.product_id) ?? "",
                quantity: (0, helpers_1.toNum)(l.quantity, 0),
                amount: (0, helpers_1.toNum)(l.amount, 0),
                productValueId: l.product_value_id ?? null,
                attributes: l.product_value_id ? (byVariantId.get(l.product_value_id)?.attributes ?? []) : [],
            })),
        };
    });
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total }, 200);
}
