import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, like, lte, sql } from "drizzle-orm";
import { orderItems, orders, paymentMethods, products } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import {
  extractLocalizedName,
  getListPagination,
  parseDateRange,
  toNum,
} from "../../services/pos/helpers";
import { resolveVariantsByProductIds } from "../../services/pos/variantService";

async function formatPosOrder(db: Request["db"], row: typeof orders.$inferSelect) {
  const [itemsRows, pmRow] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.order_id, row.id)),
    row.payment_method_id
      ? db
          .select({ id: paymentMethods.id, name: paymentMethods.name })
          .from(paymentMethods)
          .where(eq(paymentMethods.id, row.payment_method_id))
          .limit(1)
      : Promise.resolve([]),
  ]);

  const prodIds = Array.from(
    new Set(itemsRows.map((i) => i.product_id).filter(Boolean) as string[])
  );
  const [{ byVariantId }, prodRows] = await Promise.all([
    resolveVariantsByProductIds(db, prodIds),
    prodIds.length > 0
      ? db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, prodIds))
      : Promise.resolve([]),
  ]);
  const prodMap = new Map(prodRows.map((p) => [p.id, extractLocalizedName(p.name).name]));

  const pm = pmRow[0];
  return {
    id: row.id,
    order_number: row.order_number,
    type: row.type,
    price: toNum(row.price, 0),
    discount: toNum(row.discount, 0),
    tax: toNum(row.tax, 0),
    final_price: toNum(row.final_price, 0),
    payment_method: row.payment_method,
    payment_method_details: pm
      ? { id: pm.id, name: extractLocalizedName(pm.name).name }
      : null,
    products: itemsRows.map((i) => ({
      id: i.product_id,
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
  };
}

export async function listPosOrders(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const { start, end } = parseDateRange(req.query.dateFrom, req.query.dateTo);
  const conditions = [eq(orders.type, "pos")];

  if (start) conditions.push(gte(orders.createdAt, start));
  if (end) conditions.push(lte(orders.createdAt, end));
  if (req.query.cashierShiftId) conditions.push(eq(orders.cashier_shift_id, String(req.query.cashierShiftId)));
  if (req.query.shiftId) conditions.push(eq(orders.shift_id, String(req.query.shiftId)));
  if (req.query.cashierId) conditions.push(eq(orders.cashier_id, String(req.query.cashierId)));
  if (req.query.pointOfSaleId) conditions.push(eq(orders.point_of_sale_id, String(req.query.pointOfSaleId)));
  if (req.query.branchId) conditions.push(eq(orders.branch_id, String(req.query.branchId)));
  if (req.query.status) conditions.push(eq(orders.status, String(req.query.status) as any));
  if (search) conditions.push(like(orders.order_number, `%${search}%`));

  const whereClause = and(...conditions);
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

  const items = await Promise.all(rows.map((r) => formatPosOrder(db, r)));
  return SuccessResponse(res, { orders: items, page, limit, total: Number(countRow?.total || 0) }, 200);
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
