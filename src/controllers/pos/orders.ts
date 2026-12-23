import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, like, lte, sql } from "drizzle-orm";
import { orderItems, orders } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getListPagination, parseDateRange, toNum } from "../../services/pos/helpers";
import { formatPosOrder } from "../sub_admin/posOrders";

/**
 * GET /api/pos/orders
 * Lists POS orders for the cashier's branch. Defaults to TODAY only when dateFrom & dateTo are omitted.
 */
export async function listPosMyOrders(req: Request, res: Response) {
  const db = req.db;
  const branchId = req.cashier!.branchId!;
  const { page, limit, offset, search } = getListPagination(req);

  const hasCustomDate = Boolean(req.query.dateFrom || req.query.dateTo);
  let start: Date | null = null;
  let end: Date | null = null;

  if (hasCustomDate) {
    const parsed = parseDateRange(req.query.dateFrom, req.query.dateTo);
    start = parsed.start;
    end = parsed.end;
  } else {
    const todayStr = new Date().toISOString().slice(0, 10);
    const parsed = parseDateRange(todayStr, todayStr);
    start = parsed.start;
    end = parsed.end;
  }

  const conditions = [eq(orders.type, "pos"), eq(orders.branch_id, branchId)];
  if (start) conditions.push(gte(orders.createdAt, start));
  if (end) conditions.push(lte(orders.createdAt, end));
  if (req.query.paymentStatus) {
    conditions.push(eq(orders.payment_status, String(req.query.paymentStatus) as any));
  }
  if (search) {
    conditions.push(like(orders.order_number, `%${search}%`));
  }

  const whereClause = and(...conditions);
  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(orders)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(orders)
    .where(whereClause)
    .orderBy(desc(orders.createdAt))
    .limit(limit)
    .offset(offset);

  const orderIds = rows.map((r) => r.id);
  const itemCounts =
    orderIds.length > 0
      ? await db
          .select({
            orderId: orderItems.order_id,
            cnt: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)`,
          })
          .from(orderItems)
          .where(inArray(orderItems.order_id, orderIds))
          .groupBy(orderItems.order_id)
      : [];
  const countMap = new Map(itemCounts.map((c) => [c.orderId, Number(c.cnt || 0)]));

  return SuccessResponse(
    res,
    {
      orders: rows.map((row) => ({
        id: row.id,
        order_number: row.order_number,
        customerId: row.customer_id ?? null,
        customerName: row.customer_name ?? null,
        customerPhone: row.customer_phone ?? null,
        itemsCount: countMap.get(row.id) ?? 0,
        isInstallment: Boolean(row.installment_months),
        price: toNum(row.price, 0),
        discount: toNum(row.discount, 0),
        tax: toNum(row.tax, 0),
        final_price: toNum(row.final_price, 0),
        interestAmount: toNum(row.interest_amount, 0),
        paidAmount: toNum(row.paid_amount, 0),
        dueAmount: toNum(row.due_amount, 0),
        paymentStatus: row.payment_status,
        payment_method: row.payment_method,
        status: row.status,
        branchId: row.branch_id ?? null,
        branchName: row.branch_name ?? null,
        pointOfSaleId: row.point_of_sale_id ?? null,
        pointOfSaleName: row.point_of_sale_name ?? null,
        cashierId: row.cashier_id ?? null,
        cashierName: row.cashier_name ?? null,
        createdAt: row.createdAt,
      })),
      page,
      limit,
      total,
    },
    200
  );
}

export async function getPosMyOrderById(req: Request, res: Response) {
  const db = req.db;
  const branchId = req.cashier!.branchId!;
  const [row] = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.id, req.params.id),
        eq(orders.type, "pos"),
        eq(orders.branch_id, branchId)
      )
    )
    .limit(1);
  if (!row) throw new NotFound("Order not found");
  return SuccessResponse(res, { order: await formatPosOrder(db, row) }, 200);
}
