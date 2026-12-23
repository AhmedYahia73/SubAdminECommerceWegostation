import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, isNull, like, lte, or, sql } from "drizzle-orm";
import { addresses, cities, orderItems, orders, zones } from "../../models/schema";
import { ConflictError, ForbiddenError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText } from "../../utils/localization";
import { getListPagination, parseDateRange, toNum } from "../../services/pos/helpers";
import { formatPosOrder } from "../sub_admin/posOrders";
import {
  emitBranchOnlineOrderClaimed,
  emitBranchOnlineOrderUpdated,
  emitOrderUpdated,
} from "../../utils/socket";

type OrderStatus =
  | "pending"
  | "confirmed"
  | "approve"
  | "reject"
  | "faild"
  | "canceled"
  | "returned"
  | "out_for_deliver"
  | "delivered";

async function queryBranchOnlineOrders(req: Request, statusFilter?: OrderStatus) {
  const db = req.db;
  const c = req.cashier!;
  const branchId = c.branchId!;
  const { page, limit, offset, search } = getListPagination(req);
  const { start, end } = parseDateRange(req.query.dateFrom, req.query.dateTo);

  const conditions = [
    eq(orders.type, "online"),
    eq(orders.branch_id, branchId),
    or(isNull(orders.handled_by_cashier_id), eq(orders.handled_by_cashier_id, c.id))!,
  ];

  if (statusFilter) conditions.push(eq(orders.status, statusFilter));
  if (start) conditions.push(gte(orders.createdAt, start));
  if (end) conditions.push(lte(orders.createdAt, end));
  if (search) conditions.push(like(orders.order_number, `%${search}%`));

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

  const lang = extractLang(req) || "en";
  const orderIds = rows.map((r) => r.id);
  const addrIds = Array.from(new Set(rows.map((r) => r.address_id).filter(Boolean) as string[]));

  const [itemCountRows, addrRows] = await Promise.all([
    orderIds.length > 0
      ? db
          .select({
            orderId: orderItems.order_id,
            cnt: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)`,
          })
          .from(orderItems)
          .where(inArray(orderItems.order_id, orderIds))
          .groupBy(orderItems.order_id)
      : Promise.resolve([]),
    addrIds.length > 0
      ? db
          .select({
            id: addresses.id,
            cityName: cities.name,
            zoneName: zones.name,
          })
          .from(addresses)
          .leftJoin(cities, eq(addresses.city_id, cities.id))
          .leftJoin(zones, eq(addresses.zone_id, zones.id))
          .where(inArray(addresses.id, addrIds))
      : Promise.resolve([]),
  ]);

  const itemCountMap = new Map(itemCountRows.map((x) => [x.orderId, Number(x.cnt || 0)]));
  const addrMap = new Map(
    addrRows.map((a) => [
      a.id,
      {
        cityName: a.cityName ? getLocalizedText(a.cityName, lang) : null,
        zoneName: a.zoneName ? getLocalizedText(a.zoneName, lang) : null,
      },
    ])
  );

  return {
    orders: rows.map((row) => {
      const loc = row.address_id ? addrMap.get(row.address_id) : null;
      return {
        id: row.id,
        order_number: row.order_number,
        itemsCount: itemCountMap.get(row.id) ?? 0,
        isMine: row.handled_by_cashier_id === c.id,
        cityName: loc?.cityName ?? null,
        zoneName: loc?.zoneName ?? null,
        price: toNum(row.price, 0),
        discount: toNum(row.discount, 0),
        tax: toNum(row.tax, 0),
        final_price: toNum(row.final_price, 0),
        shiping_price: toNum(row.shiping_price, 0),
        payment_method: row.payment_method,
        customer_name: row.customer_name ?? null,
        customer_phone: row.customer_phone ?? null,
        status: row.status,
        reject_reason: row.reject_reason ?? null,
        branchId: row.branch_id ?? null,
        branchName: row.branch_name ?? null,
        handledByCashierId: row.handled_by_cashier_id ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    }),
    page,
    limit,
    total,
  };
}

export async function getPosOnlineOrderCounts(req: Request, res: Response) {
  const db = req.db;
  const c = req.cashier!;
  const branchId = c.branchId!;

  const rows = await db
    .select({
      status: orders.status,
      cnt: sql<number>`COUNT(*)`,
    })
    .from(orders)
    .where(
      and(
        eq(orders.type, "online"),
        eq(orders.branch_id, branchId),
        or(isNull(orders.handled_by_cashier_id), eq(orders.handled_by_cashier_id, c.id))!
      )
    )
    .groupBy(orders.status);

  const counts: Record<string, number> = {
    all: 0,
    pending: 0,
    confirmed: 0,
    approve: 0,
    reject: 0,
    faild: 0,
    canceled: 0,
    returned: 0,
    out_for_deliver: 0,
    delivered: 0,
  };
  for (const r of rows) {
    const n = Number(r.cnt || 0);
    counts[r.status] = n;
    counts.all += n;
  }

  return SuccessResponse(res, counts, 200);
}

export async function listAllPosOnlineOrders(req: Request, res: Response) {
  return SuccessResponse(res, await queryBranchOnlineOrders(req), 200);
}

export function makePosOnlineOrdersByStatusHandler(status: OrderStatus) {
  return async (req: Request, res: Response) => {
    return SuccessResponse(res, await queryBranchOnlineOrders(req, status), 200);
  };
}

export async function getPosOnlineOrderById(req: Request, res: Response) {
  const db = req.db;
  const c = req.cashier!;
  const [row] = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.id, req.params.id),
        eq(orders.type, "online"),
        eq(orders.branch_id, c.branchId!)
      )
    )
    .limit(1);

  if (!row) throw new NotFound("Online order not found for this branch");
  if (row.handled_by_cashier_id && row.handled_by_cashier_id !== c.id) {
    throw new ForbiddenError("This online order is already being handled by another cashier");
  }

  return SuccessResponse(res, { order: await formatPosOrder(db, row) }, 200);
}

/**
 * Atomically claims an unclaimed branch online order (or updates one already claimed by this cashier)
 * and broadcasts real-time Socket.IO events so other cashiers in the branch immediately remove it.
 */
export async function updatePosOnlineOrderStatus(req: Request, res: Response) {
  const db = req.db;
  const c = req.cashier!;
  const branchId = c.branchId!;
  const { id } = req.params;
  const { status, reject_reason } = req.body as {
    status: OrderStatus;
    reject_reason?: string | null;
  };

  const [existing] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.type, "online"), eq(orders.branch_id, branchId)))
    .limit(1);
  if (!existing) throw new NotFound("Online order not found for this branch");

  if (existing.handled_by_cashier_id && existing.handled_by_cashier_id !== c.id) {
    throw new ConflictError("This online order is already being handled by another cashier");
  }

  const wasUnclaimed = !existing.handled_by_cashier_id;

  // Atomic conditional update to prevent two cashiers claiming the same order simultaneously
  const updateRes = await db
    .update(orders)
    .set({
      status,
      reject_reason: reject_reason !== undefined ? reject_reason : existing.reject_reason,
      handled_by_cashier_id: c.id,
    })
    .where(
      and(
        eq(orders.id, id),
        eq(orders.branch_id, branchId),
        or(isNull(orders.handled_by_cashier_id), eq(orders.handled_by_cashier_id, c.id))!
      )
    );

  const affected =
    Array.isArray(updateRes) && (updateRes[0] as any)?.affectedRows !== undefined
      ? Number((updateRes[0] as any).affectedRows)
      : 1;
  if (affected === 0) {
    throw new ConflictError("This online order was just claimed by another cashier");
  }

  const [updated] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  const formatted = await formatPosOrder(db, updated);

  const subdomain = req.subdomain || "";
  if (subdomain) {
    if (wasUnclaimed) {
      emitBranchOnlineOrderClaimed(subdomain, branchId, {
        orderId: updated.id,
        handledByCashierId: c.id,
        status: updated.status,
      });
    }
    emitBranchOnlineOrderUpdated(subdomain, branchId, formatted as unknown as Record<string, unknown>);
    emitOrderUpdated(subdomain, formatted as unknown as Record<string, unknown>);
  }

  return SuccessResponse(res, { order: formatted }, 200);
}
