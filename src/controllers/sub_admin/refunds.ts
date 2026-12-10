import { Request, Response } from "express";
import { and, desc, eq, gte, like, lte, or, sql, SQL } from "drizzle-orm";
import {
  addresses,
  cities,
  customers,
  orders,
  refunds,
  zones,
} from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";
import {
  fetchRefundProductsMap,
  formatRefundRecord,
  refundBaseSelect,
} from "../../services/refundService";

function parseDateBound(raw: string, bound: "start" | "end"): Date {
  const trimmed = raw.trim();
  const parsed = new Date(trimmed);
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    if (bound === "start") {
      parsed.setUTCHours(0, 0, 0, 0);
    } else {
      parsed.setUTCHours(23, 59, 59, 999);
    }
  }
  return parsed;
}

// 1. Fetch All Refunds (Paginated with optional filters)
export async function getAllRefunds(req: Request, res: Response) {
  const db = req.db;
  const lang = typeof req.query.lang === "string" ? req.query.lang.trim() : undefined;
  const statusFilter = req.query.status as "pending" | "approve" | "reject" | undefined;
  const dateFrom = typeof req.query.date_from === "string" ? req.query.date_from.trim() : "";
  const dateTo = typeof req.query.date_to === "string" ? req.query.date_to.trim() : "";
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const customerId = typeof req.query.customer_id === "string" ? req.query.customer_id.trim() : "";
  const orderId = typeof req.query.order_id === "string" ? req.query.order_id.trim() : "";

  const { page, limit, offset } = getPaginationParams(req);

  const conditions: SQL[] = [];
  if (statusFilter) {
    conditions.push(eq(refunds.status, statusFilter));
  }
  if (dateFrom) {
    conditions.push(gte(refunds.createdAt, parseDateBound(dateFrom, "start")));
  }
  if (dateTo) {
    conditions.push(lte(refunds.createdAt, parseDateBound(dateTo, "end")));
  }
  if (customerId) {
    conditions.push(eq(refunds.customer_id, customerId));
  }
  if (orderId) {
    conditions.push(eq(refunds.order_id, orderId));
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      or(
        like(orders.customer_name, pattern),
        like(orders.customer_phone, pattern),
        like(customers.name, pattern),
        like(customers.phone, pattern),
        sql`CAST(${orders.order_number} AS CHAR) LIKE ${pattern}`
      )!
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(refunds)
    .innerJoin(orders, eq(refunds.order_id, orders.id))
    .leftJoin(customers, eq(refunds.customer_id, customers.id))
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

// 2. Get Refund Status Counts
export async function getRefundStatusCounts(req: Request, res: Response) {
  const db = req.db;

  const rows = await db
    .select({
      status: refunds.status,
      total: sql<number>`count(*)`,
    })
    .from(refunds)
    .groupBy(refunds.status);

  const counts: Record<"pending" | "approve" | "reject", number> = {
    pending: 0,
    approve: 0,
    reject: 0,
  };

  for (const row of rows) {
    if (row.status in counts) {
      counts[row.status] = Number(row.total || 0);
    }
  }

  return SuccessResponse(res, { counts }, 200);
}

// 3. Unpaginated Relational Lists for Refunds
export async function getRefundLists(req: Request, res: Response) {
  const db = req.db;

  const [ordersList, customersList] = await Promise.all([
    db
      .select({
        id: orders.id,
        name: orders.order_number,
      })
      .from(orders),
    db
      .select({
        id: customers.id,
        name: customers.name,
        phone: customers.phone,
      })
      .from(customers),
  ]);

  return SuccessResponse(
    res,
    {
      orders: ordersList,
      customers: customersList,
    },
    200
  );
}

// 4. Get Refund By ID
export async function getRefundById(req: Request, res: Response) {
  const db = req.db;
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
    .where(eq(refunds.id, id))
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

// 5. Update Refund Status (approve or reject; reject_reason required if reject)
export async function updateRefundStatus(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { status, reject_reason } = req.body as {
    status: "approve" | "reject";
    reject_reason?: string | null;
  };

  const trimmedReason = typeof reject_reason === "string" ? reject_reason.trim() : "";
  if (status === "reject" && !trimmedReason) {
    throw new BadRequest("reject_reason is required when status is reject");
  }

  const [existing] = await db
    .select({ id: refunds.id, status: refunds.status })
    .from(refunds)
    .where(eq(refunds.id, id))
    .limit(1);

  if (!existing) throw new NotFound("Refund not found");

  const resolvedRejectReason = status === "reject" ? trimmedReason : null;

  await db
    .update(refunds)
    .set({
      status,
      reject_reason: resolvedRejectReason,
    })
    .where(eq(refunds.id, id));

  return SuccessResponse(
    res,
    {
      message: "Refund status updated successfully",
      status,
      reject_reason: resolvedRejectReason,
    },
    200
  );
}
