import crypto from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, ne, sql, SQL } from "drizzle-orm";
import {
  addresses,
  cities,
  customers,
  orderItems,
  orders,
  refundProducts,
  refunds,
  zones,
} from "../../models/schema";
import { BadRequest, ForbiddenError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";
import {
  fetchRefundProductsMap,
  formatRefundRecord,
  refundBaseSelect,
} from "../../services/refundService";

function sameValueIds(a: unknown, b: string[]): boolean {
  const arrA = Array.isArray(a) ? [...a].map(String).sort() : [];
  const arrB = [...b].map(String).sort();
  if (arrA.length !== arrB.length) return false;
  return arrA.every((val, idx) => val === arrB[idx]);
}

// 1. Create Refund Request (optionalAuth: sets customer_id & is_guest=false when authenticated, else is_guest=true)
export async function createUserRefund(req: Request, res: Response) {
  const db = req.db;
  const isAuthenticated = Boolean(req.user?.id);
  const customerId = isAuthenticated ? req.user!.id : null;
  const isGuest = !isAuthenticated;

  const { order_id, reasons, refundProduct: requestedItems } = req.body as {
    order_id: string;
    reasons: string;
    refundProduct: {
      product_id?: string | null;
      bundle_id?: string | null;
      values_ids?: string[];
      quantity?: number;
    }[];
  };

  if (customerId) {
    const [customer] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1);
    if (!customer) throw new NotFound("Customer not found");
  }

  const [order] = await db
    .select({
      id: orders.id,
      customer_id: orders.customer_id,
    })
    .from(orders)
    .where(eq(orders.id, order_id))
    .limit(1);

  if (!order) throw new NotFound("Order not found");

  if (customerId && order.customer_id !== customerId) {
    throw new ForbiddenError("You do not have permission to request a refund for this order");
  }

  const itemsInOrder = await db
    .select({
      id: orderItems.id,
      product_id: orderItems.product_id,
      bundle_id: orderItems.bundle_id,
      value_ids: orderItems.value_ids,
      quantity: orderItems.quantity,
      final_price: orderItems.final_price,
    })
    .from(orderItems)
    .where(eq(orderItems.order_id, order_id));

  if (itemsInOrder.length === 0) {
    throw new BadRequest("No items found for this order");
  }

  // Track already-refunded quantities (pending or approve) per order item so cumulative refunds cannot exceed ordered quantity
  const existingRefundItems = await db
    .select({
      product_id: refundProducts.product_id,
      bundle_id: refundProducts.bundle_id,
      values_ids: refundProducts.values_ids,
      quantity: refundProducts.quantity,
    })
    .from(refundProducts)
    .innerJoin(refunds, eq(refundProducts.refund_id, refunds.id))
    .where(and(eq(refunds.order_id, order_id), ne(refunds.status, "reject")));

  const usedQtyByOrderItem = new Map<string, number>();

  for (const existingItem of existingRefundItems) {
    const existingValues = Array.isArray(existingItem.values_ids) ? existingItem.values_ids : [];
    const matched = itemsInOrder.find((oi) => {
      if (existingItem.product_id) {
        return oi.product_id === existingItem.product_id && sameValueIds(oi.value_ids, existingValues);
      }
      if (existingItem.bundle_id) {
        return oi.bundle_id === existingItem.bundle_id && sameValueIds(oi.value_ids, existingValues);
      }
      return false;
    });
    if (matched) {
      usedQtyByOrderItem.set(
        matched.id,
        (usedQtyByOrderItem.get(matched.id) ?? 0) + existingItem.quantity
      );
    }
  }

  let totalFinalPrice = 0;

  for (const reqItem of requestedItems) {
    const reqValues = Array.isArray(reqItem.values_ids) ? reqItem.values_ids : [];
    const refundQty = reqItem.quantity ?? 1;

    const matchedOrderItem = itemsInOrder.find((oi) => {
      if (reqItem.product_id) {
        return oi.product_id === reqItem.product_id && sameValueIds(oi.value_ids, reqValues);
      }
      if (reqItem.bundle_id) {
        return oi.bundle_id === reqItem.bundle_id && sameValueIds(oi.value_ids, reqValues);
      }
      return false;
    });

    if (!matchedOrderItem) {
      throw new BadRequest("Requested product or bundle with the specified values was not found in this order");
    }

    const cumulativeQty = (usedQtyByOrderItem.get(matchedOrderItem.id) ?? 0) + refundQty;
    if (matchedOrderItem.quantity <= 0 || cumulativeQty > matchedOrderItem.quantity) {
      throw new BadRequest("Refund quantity cannot exceed ordered quantity");
    }

    usedQtyByOrderItem.set(matchedOrderItem.id, cumulativeQty);
    totalFinalPrice += (Number(matchedOrderItem.final_price) / matchedOrderItem.quantity) * refundQty;
  }

  const finalPriceStr = (Math.round(totalFinalPrice * 100) / 100).toFixed(2);
  const refundId = crypto.randomUUID();

  await db.insert(refunds).values({
    id: refundId,
    order_id,
    customer_id: customerId,
    is_guest: isGuest,
    final_price: finalPriceStr,
    reasons: reasons.trim(),
    status: "pending",
  });

  await db.insert(refundProducts).values(
    requestedItems.map((reqItem) => ({
      refund_id: refundId,
      product_id: reqItem.product_id ?? null,
      bundle_id: reqItem.bundle_id ?? null,
      values_ids: Array.isArray(reqItem.values_ids) ? reqItem.values_ids : [],
      quantity: reqItem.quantity ?? 1,
    }))
  );

  return SuccessResponse(
    res,
    {
      message: "Refund request created successfully",
      refund: {
        id: refundId,
        order_id,
        customer_id: customerId,
        is_guest: isGuest,
        final_price: Number(finalPriceStr),
        reasons: reasons.trim(),
        status: "pending",
      },
    },
    201
  );
}

// 2. Fetch Customer Refunds (Paginated, same shape as sub_admin)
export async function getUserRefunds(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const lang = typeof req.query.lang === "string" ? req.query.lang.trim() : undefined;
  const statusFilter = req.query.status as "pending" | "approve" | "reject" | undefined;
  const orderId = typeof req.query.order_id === "string" ? req.query.order_id.trim() : "";

  const { page, limit, offset } = getPaginationParams(req);

  const conditions: SQL[] = [eq(refunds.customer_id, customerId)];
  if (statusFilter) {
    conditions.push(eq(refunds.status, statusFilter));
  }
  if (orderId) {
    conditions.push(eq(refunds.order_id, orderId));
  }

  const whereClause = and(...conditions);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(refunds)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select(refundBaseSelect)
    .from(refunds)
    .innerJoin(orders, eq(refunds.order_id, orders.id))
    .leftJoin(customers, eq(refunds.customer_id, customers.id))
    .leftJoin(addresses, eq(orders.address_id, addresses.id))
    .leftJoin(cities, eq(addresses.city_id, cities.id))
    .leftJoin(zones, eq(addresses.zone_id, zones.id))
    .where(whereClause)
    .orderBy(desc(refunds.createdAt))
    .limit(limit)
    .offset(offset);

  const refundIds = rows.map((r) => r.id);
  const productsMap = await fetchRefundProductsMap(db, refundIds, lang);

  const formatted = rows.map((row) =>
    formatRefundRecord(row, productsMap.get(row.id) ?? [], lang)
  );

  return SuccessResponse(
    res,
    {
      refunds: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 3. Get Single Customer Refund By ID
export async function getUserRefundById(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const { id } = req.params;
  const lang = typeof req.query.lang === "string" ? req.query.lang.trim() : undefined;

  const [row] = await db
    .select(refundBaseSelect)
    .from(refunds)
    .innerJoin(orders, eq(refunds.order_id, orders.id))
    .leftJoin(customers, eq(refunds.customer_id, customers.id))
    .leftJoin(addresses, eq(orders.address_id, addresses.id))
    .leftJoin(cities, eq(addresses.city_id, cities.id))
    .leftJoin(zones, eq(addresses.zone_id, zones.id))
    .where(and(eq(refunds.id, id), eq(refunds.customer_id, customerId)))
    .limit(1);

  if (!row) throw new NotFound("Refund not found");

  const productsMap = await fetchRefundProductsMap(db, [row.id], lang);

  return SuccessResponse(
    res,
    {
      refund: formatRefundRecord(row, productsMap.get(row.id) ?? [], lang),
    },
    200
  );
}
