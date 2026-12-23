import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, like, lte, sql } from "drizzle-orm";
import {
  orderInstallments,
  orderItems,
  orderPayments,
  orders,
  paymentMethods,
  products,
} from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import {
  extractLocalizedName,
  getListPagination,
  parseDateRange,
  round2,
  toNum,
} from "../../services/pos/helpers";
import { resolveVariantsByProductIds } from "../../services/pos/variantService";

export async function formatPosOrder(db: Request["db"], row: typeof orders.$inferSelect) {
  const [itemsRows, pmRow, installmentRows, paymentRows] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.order_id, row.id)),
    row.payment_method_id
      ? db
          .select({ id: paymentMethods.id, name: paymentMethods.name })
          .from(paymentMethods)
          .where(eq(paymentMethods.id, row.payment_method_id))
          .limit(1)
      : Promise.resolve([]),
    db
      .select()
      .from(orderInstallments)
      .where(eq(orderInstallments.order_id, row.id))
      .orderBy(orderInstallments.month_number),
    db.select().from(orderPayments).where(eq(orderPayments.order_id, row.id)),
  ]);

  const prodIds = Array.from(
    new Set(itemsRows.map((i) => i.product_id).filter(Boolean) as string[])
  );
  const [{ byVariantId }, prodRows] = await Promise.all([
    resolveVariantsByProductIds(db, prodIds),
    prodIds.length > 0
      ? db
          .select({ id: products.id, name: products.name })
          .from(products)
          .where(inArray(products.id, prodIds))
      : Promise.resolve([]),
  ]);
  const prodMap = new Map(prodRows.map((p) => [p.id, extractLocalizedName(p.name).name]));

  const pm = pmRow[0];
  const installment =
    row.installment_months && installmentRows.length > 0
      ? {
          months: row.installment_months,
          downPayment: toNum(row.installment_down_payment, 0),
          interestRate: toNum(row.installment_interest_rate, 0),
          interestAmount: toNum(row.interest_amount, 0),
          schedule: installmentRows.map((inst) => ({
            id: inst.id,
            month: inst.month_number,
            amount: toNum(inst.amount, 0),
            paidAmount: toNum(inst.paid_amount, 0),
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
    price: toNum(row.price, 0),
    discount: toNum(row.discount, 0),
    tax: toNum(row.tax, 0),
    final_price: toNum(row.final_price, 0),
    interestAmount: toNum(row.interest_amount, 0),
    customerId: row.customer_id ?? null,
    paymentStatus: row.payment_status,
    paidAmount: toNum(row.paid_amount, 0),
    dueAmount: toNum(row.due_amount, 0),
    installment,
    payments: paymentRows.map((p) => ({
      id: p.id,
      financialAccountId: p.financial_account_id,
      method: p.method,
      amount: toNum(p.amount, 0),
      isDuePayment: Boolean(p.is_due_payment),
      createdAt: p.createdAt,
    })),
    payment_method: row.payment_method,
    payment_method_details: pm
      ? { id: pm.id, name: extractLocalizedName(pm.name).name }
      : null,
    products: itemsRows.map((i) => ({
      id: i.product_id,
      orderItemId: i.id,
      name: i.product_id ? (prodMap.get(i.product_id) ?? "") : "",
      price: toNum(i.price, 0),
      discount: toNum(i.discount, 0),
      tax: toNum(i.tax, 0),
      final_price: toNum(i.final_price, 0),
      quantity: toNum(i.quantity, 0),
      productValueId: i.product_value_id ?? null,
      attributes: i.product_value_id ? (byVariantId.get(i.product_value_id)?.attributes ?? []) : [],
    })),
    reject_reason: row.reject_reason ?? null,
    shiping: row.shiping ?? null,
    shiping_price: toNum(row.shiping_price, 0),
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

function buildPosOrderConditions(req: Request) {
  const { search } = getListPagination(req);
  const rawFrom = req.query.startTime ?? req.query.dateFrom;
  const rawTo = req.query.endTime ?? req.query.dateTo;
  const { start, end } = parseDateRange(rawFrom, rawTo);
  const conditions = [eq(orders.type, "pos")];

  if (start) conditions.push(gte(orders.createdAt, start));
  if (end) conditions.push(lte(orders.createdAt, end));
  if (req.query.cashierShiftId) {
    conditions.push(eq(orders.cashier_shift_id, String(req.query.cashierShiftId)));
  }
  if (req.query.shiftId) {
    // Section 19.1: shiftId in /orders/pos filters by worked-shift id
    conditions.push(eq(orders.cashier_shift_id, String(req.query.shiftId)));
  }
  if (req.query.cashierId) conditions.push(eq(orders.cashier_id, String(req.query.cashierId)));
  if (req.query.pointOfSaleId) {
    conditions.push(eq(orders.point_of_sale_id, String(req.query.pointOfSaleId)));
  }
  if (req.query.branchId) conditions.push(eq(orders.branch_id, String(req.query.branchId)));
  if (req.query.paymentMethodId) {
    conditions.push(eq(orders.payment_method_id, String(req.query.paymentMethodId)));
  }
  if (req.query.status) conditions.push(eq(orders.status, String(req.query.status) as any));
  if (search) conditions.push(like(orders.order_number, `%${search}%`));

  return and(...conditions);
}

export async function listPosOrders(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getListPagination(req);
  const whereClause = buildPosOrderConditions(req);

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(orders)
    .where(whereClause);
  const rows = await db
    .select()
    .from(orders)
    .where(whereClause)
    .orderBy(desc(orders.createdAt))
    .limit(limit)
    .offset(offset);

  const pmIds = Array.from(
    new Set(rows.map((r) => r.payment_method_id).filter(Boolean) as string[])
  );
  const pmRows =
    pmIds.length > 0
      ? await db
          .select({ id: paymentMethods.id, name: paymentMethods.name })
          .from(paymentMethods)
          .where(inArray(paymentMethods.id, pmIds))
      : [];
  const pmMap = new Map(pmRows.map((p) => [p.id, extractLocalizedName(p.name).name]));

  const summaryOrders = rows.map((row) => ({
    id: row.id,
    order_number: row.order_number,
    price: toNum(row.price, 0),
    discount: toNum(row.discount, 0),
    tax: toNum(row.tax, 0),
    final_price: toNum(row.final_price, 0),
    interestAmount: toNum(row.interest_amount, 0),
    paidAmount: toNum(row.paid_amount, 0),
    dueAmount: toNum(row.due_amount, 0),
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

  return SuccessResponse(
    res,
    { orders: summaryOrders, page, limit, total: Number(countRow?.total || 0) },
    200
  );
}

export async function getPosOrderStats(req: Request, res: Response) {
  const db = req.db;
  const whereClause = buildPosOrderConditions(req);

  const [agg] = await db
    .select({
      totalOrders: sql<number>`COUNT(*)`,
      // totalSales includes final_price + interest_amount (covers unpaid due & installment interest)
      totalSales: sql<string>`COALESCE(SUM(${orders.final_price} + ${orders.interest_amount}), 0)`,
      // totalPaid includes all actual payments collected (full + installment down payments + later due/installment payments)
      totalPaid: sql<string>`COALESCE(SUM(${orders.paid_amount}), 0)`,
      totalDiscount: sql<string>`COALESCE(SUM(${orders.discount}), 0)`,
      totalTax: sql<string>`COALESCE(SUM(${orders.tax}), 0)`,
    })
    .from(orders)
    .where(whereClause);

  return SuccessResponse(
    res,
    {
      totalSales: round2(toNum(agg?.totalSales, 0)),
      totalPaid: round2(toNum(agg?.totalPaid, 0)),
      totalOrders: Number(agg?.totalOrders || 0),
      totalDiscount: round2(toNum(agg?.totalDiscount, 0)),
      totalTax: round2(toNum(agg?.totalTax, 0)),
    },
    200
  );
}

export async function getPosOrderById(req: Request, res: Response) {
  const [row] = await req.db
    .select()
    .from(orders)
    .where(and(eq(orders.id, req.params.id), eq(orders.type, "pos")))
    .limit(1);
  if (!row) throw new NotFound("Order not found");
  return SuccessResponse(res, { order: await formatPosOrder(req.db, row) }, 200);
}
