import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import {
  branches,
  categories,
  expenses,
  financialAccounts,
  orderItems,
  orderPayments,
  orders,
  posReturnLines,
  posReturns,
  products,
} from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import {
  extractLocalizedName,
  getListPagination,
  parseDateRange,
  round2,
  toNum,
} from "../../services/pos/helpers";
import { resolveVariantsByProductIds } from "../../services/pos/variantService";
import { extractLang, getLocalizedText } from "../../utils/localization";

/**
 * Section 20: GET /api/sub_admin/reports/products
 * Sold count & totalPrice on POS orders in the date range, minus returns in that range.
 */
export async function getPosProductsReport(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset, search } = getListPagination(req);
  const { start, end } = parseDateRange(req.query.from, req.query.to);
  const categoryId = typeof req.query.categoryId === "string" ? req.query.categoryId.trim() : "";

  const saleConds = [eq(orders.type, "pos")];
  if (start) saleConds.push(gte(orders.createdAt, start));
  if (end) saleConds.push(lte(orders.createdAt, end));
  if (categoryId) saleConds.push(eq(products.category_id, categoryId));

  const soldRows = await db
    .select({
      productId: products.id,
      productName: products.name,
      categoryId: categories.id,
      categoryName: categories.name,
      soldQty: sql<string>`COALESCE(SUM(${orderItems.quantity}), 0)`,
      soldTotal: sql<string>`COALESCE(SUM(${orderItems.final_price}), 0)`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.order_id, orders.id))
    .innerJoin(products, eq(orderItems.product_id, products.id))
    .leftJoin(categories, eq(products.category_id, categories.id))
    .where(and(...saleConds))
    .groupBy(products.id, products.name, categories.id, categories.name);

  const retConds = [];
  if (start) retConds.push(gte(posReturns.createdAt, start));
  if (end) retConds.push(lte(posReturns.createdAt, end));

  const returnedRows = await db
    .select({
      productId: posReturnLines.product_id,
      returnedQty: sql<string>`COALESCE(SUM(${posReturnLines.quantity}), 0)`,
      returnedTotal: sql<string>`COALESCE(SUM(${posReturnLines.amount}), 0)`,
    })
    .from(posReturnLines)
    .innerJoin(posReturns, eq(posReturnLines.return_id, posReturns.id))
    .where(retConds.length > 0 ? and(...retConds) : undefined)
    .groupBy(posReturnLines.product_id);

  const retMap = new Map(
    returnedRows.map((r) => [
      r.productId,
      { qty: toNum(r.returnedQty, 0), total: toNum(r.returnedTotal, 0) },
    ])
  );

  const searchLower = search.toLowerCase();
  const combined = soldRows
    .map((r) => {
      const name = getLocalizedText(r.productName, lang) || extractLocalizedName(r.productName).name;
      const catName = r.categoryName
        ? getLocalizedText(r.categoryName, lang) || extractLocalizedName(r.categoryName).name
        : null;
      const ret = retMap.get(r.productId) ?? { qty: 0, total: 0 };
      const soldCount = round2(Math.max(0, toNum(r.soldQty, 0) - ret.qty));
      const totalPrice = round2(Math.max(0, toNum(r.soldTotal, 0) - ret.total));
      const averagePrice = soldCount > 0 ? round2(totalPrice / soldCount) : 0;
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
      if (!searchLower) return true;
      return (
        item.name.toLowerCase().includes(searchLower) ||
        (item.category?.name.toLowerCase().includes(searchLower) ?? false)
      );
    })
    .sort((a, b) => b.totalPrice - a.totalPrice);

  const total = combined.length;
  const items = combined.slice(offset, offset + limit);

  return SuccessResponse(res, { items, page, limit, total }, 200);
}

/**
 * Section 21: GET /api/sub_admin/reports/financial
 */
export async function getPosFinancialReport(req: Request, res: Response) {
  const db = req.db;
  const { start, end } = parseDateRange(req.query.startDate, req.query.endDate);

  const accounts = await db.select().from(financialAccounts);

  const payConds = [];
  if (start) payConds.push(gte(orderPayments.createdAt, start));
  if (end) payConds.push(lte(orderPayments.createdAt, end));

  const expConds = [];
  if (start) expConds.push(gte(expenses.createdAt, start));
  if (end) expConds.push(lte(expenses.createdAt, end));

  const retConds = [];
  if (start) retConds.push(gte(posReturns.createdAt, start));
  if (end) retConds.push(lte(posReturns.createdAt, end));

  const [revRows, expRows, retRows] = await Promise.all([
    db
      .select({
        accountId: orderPayments.financial_account_id,
        total: sql<string>`COALESCE(SUM(${orderPayments.amount}), 0)`,
        cnt: sql<number>`COUNT(*)`,
      })
      .from(orderPayments)
      .where(payConds.length > 0 ? and(...payConds) : undefined)
      .groupBy(orderPayments.financial_account_id),
    db
      .select({
        accountId: expenses.financial_account_id,
        total: sql<string>`COALESCE(SUM(${expenses.amount}), 0)`,
        cnt: sql<number>`COUNT(*)`,
      })
      .from(expenses)
      .where(expConds.length > 0 ? and(...expConds) : undefined)
      .groupBy(expenses.financial_account_id),
    db
      .select({
        accountId: posReturns.financial_account_id,
        total: sql<string>`COALESCE(SUM(${posReturns.refunded_amount}), 0)`,
        cnt: sql<number>`COUNT(*)`,
      })
      .from(posReturns)
      .where(retConds.length > 0 ? and(...retConds) : undefined)
      .groupBy(posReturns.financial_account_id),
  ]);

  const revMap = new Map(revRows.map((r) => [r.accountId, { total: toNum(r.total, 0), cnt: Number(r.cnt || 0) }]));
  const expMap = new Map(expRows.map((r) => [r.accountId, { total: toNum(r.total, 0), cnt: Number(r.cnt || 0) }]));
  const retMap = new Map(retRows.map((r) => [r.accountId, { total: toNum(r.total, 0), cnt: Number(r.cnt || 0) }]));

  let transactionCount = 0;
  let totalBalance = 0;

  const formattedAccounts = accounts.map((acc) => {
    const rev = revMap.get(acc.id) ?? { total: 0, cnt: 0 };
    const exp = expMap.get(acc.id) ?? { total: 0, cnt: 0 };
    const ret = retMap.get(acc.id) ?? { total: 0, cnt: 0 };
    const bal = round2(toNum(acc.balance, 0));
    totalBalance = round2(totalBalance + bal);
    transactionCount += rev.cnt + exp.cnt + ret.cnt;
    return {
      id: acc.id,
      name: acc.name,
      nameAr: acc.name_ar,
      balance: bal,
      revenue: round2(rev.total),
      expenses: round2(exp.total),
      returns: round2(ret.total),
    };
  });

  return SuccessResponse(
    res,
    {
      transactionCount,
      totalBalance,
      accounts: formattedAccounts,
    },
    200
  );
}

/**
 * Section 22: GET /api/sub_admin/reports/returns
 */
export async function getPosReturnsReport(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getListPagination(req);
  const { start, end } = parseDateRange(req.query.startDate, req.query.endDate);
  const branchId = typeof req.query.branchId === "string" ? req.query.branchId.trim() : "";

  const conds = [];
  if (start) conds.push(gte(posReturns.createdAt, start));
  if (end) conds.push(lte(posReturns.createdAt, end));
  if (branchId) conds.push(eq(posReturns.branch_id, branchId));

  const whereClause = conds.length > 0 ? and(...conds) : undefined;
  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(posReturns)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const retRows = await db
    .select()
    .from(posReturns)
    .where(whereClause)
    .orderBy(desc(posReturns.createdAt))
    .limit(limit)
    .offset(offset);

  if (retRows.length === 0) {
    return SuccessResponse(res, { items: [], page, limit, total }, 200);
  }

  const retIds = retRows.map((r) => r.id);
  const branchIds = Array.from(new Set(retRows.map((r) => r.branch_id)));
  const accIds = Array.from(new Set(retRows.map((r) => r.financial_account_id)));

  const [linesRows, branchRows, accRows] = await Promise.all([
    db.select().from(posReturnLines).where(inArray(posReturnLines.return_id, retIds)),
    db.select().from(branches).where(inArray(branches.id, branchIds)),
    db.select().from(financialAccounts).where(inArray(financialAccounts.id, accIds)),
  ]);

  const prodIds = Array.from(new Set(linesRows.map((l) => l.product_id)));
  const [{ byVariantId }, prodRows] = await Promise.all([
    resolveVariantsByProductIds(db, prodIds),
    prodIds.length > 0
      ? db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, prodIds))
      : Promise.resolve([]),
  ]);

  const branchMap = new Map(branchRows.map((b) => [b.id, b]));
  const accMap = new Map(accRows.map((a) => [a.id, a]));
  const prodMap = new Map(
    prodRows.map((p) => [p.id, getLocalizedText(p.name, lang) || extractLocalizedName(p.name).name])
  );

  const linesByReturn = new Map<string, typeof linesRows>();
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
      amount: toNum(r.refunded_amount, 0),
      totalAmount: toNum(r.total_amount, 0),
      dueDeductedAmount: toNum(r.due_deducted_amount, 0),
      financialAccount: a
        ? { id: a.id, name: a.name, nameAr: a.name_ar }
        : { id: r.financial_account_id, name: "", nameAr: "" },
      date: r.createdAt instanceof Date ? r.createdAt.toISOString().slice(0, 10) : String(r.createdAt).slice(0, 10),
      orderReference: r.order_number,
      products: rLines.map((l) => ({
        productId: l.product_id,
        name: prodMap.get(l.product_id) ?? "",
        quantity: toNum(l.quantity, 0),
        amount: toNum(l.amount, 0),
        productValueId: l.product_value_id ?? null,
        attributes: l.product_value_id ? (byVariantId.get(l.product_value_id)?.attributes ?? []) : [],
      })),
    };
  });

  return SuccessResponse(res, { items, page, limit, total }, 200);
}
