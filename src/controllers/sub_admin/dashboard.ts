import { Request, Response } from "express";
import { and, desc, eq, gte, lte, notInArray, sql } from "drizzle-orm";
import { brands, categories, customers, orderItems, orders, products } from "../../models/schema";
import { BadRequest } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText } from "../../utils/localization";

const EXCLUDED_ORDER_STATUSES = ["canceled", "faild", "returned"] as const;

const ALL_ORDER_STATUSES = [
  "pending",
  "approve",
  "reject",
  "faild",
  "canceled",
  "returned",
  "out_for_deliver",
  "delivered",
] as const;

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

function resolveDateRange(req: Request): { fromDate: Date; toDate: Date } {
  const now = new Date();
  const rawFrom = typeof req.query.from === "string" ? req.query.from.trim() : "";
  const rawTo = typeof req.query.to === "string" ? req.query.to.trim() : "";

  const fromDate = rawFrom
    ? parseDateBound(rawFrom, "start")
    : new Date(Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0, 0));

  const toDate = rawTo ? parseDateBound(rawTo, "end") : now;

  if (fromDate > toDate) {
    throw new BadRequest("'from' date cannot be greater than 'to' date");
  }

  return { fromDate, toDate };
}

export async function getDashboardStats(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { fromDate, toDate } = resolveDateRange(req);

  const dateFilter = and(
    gte(orders.createdAt, fromDate),
    lte(orders.createdAt, toDate)
  );

  const validOrdersFilter = and(
    dateFilter,
    notInArray(orders.status, [...EXCLUDED_ORDER_STATUSES])
  );

  // 1. Order counts per status
  const statusRows = await db
    .select({
      status: orders.status,
      count: sql<number>`COUNT(*)`,
    })
    .from(orders)
    .where(dateFilter)
    .groupBy(orders.status);

  const ordersByStatus: Record<(typeof ALL_ORDER_STATUSES)[number], number> = {
    pending: 0,
    approve: 0,
    reject: 0,
    faild: 0,
    canceled: 0,
    returned: 0,
    out_for_deliver: 0,
    delivered: 0,
  };

  for (const row of statusRows) {
    if (row.status in ordersByStatus) {
      ordersByStatus[row.status as keyof typeof ordersByStatus] = Number(row.count || 0);
    }
  }

  // 2. Monthly final_price for orders != canceled, faild, returned
  const monthExpr = sql<string>`DATE_FORMAT(${orders.createdAt}, '%Y-%m')`;
  const monthlyRevenueRows = await db
    .select({
      month: monthExpr,
      final_price: sql<string>`COALESCE(SUM(${orders.final_price}), 0)`,
    })
    .from(orders)
    .where(validOrdersFilter)
    .groupBy(monthExpr)
    .orderBy(monthExpr);

  const monthlyRevenue = monthlyRevenueRows.map((row) => ({
    month: row.month,
    final_price: Number(Number(row.final_price || 0).toFixed(2)),
  }));

  // 3. Top 5 best-selling products within date range (excluding canceled, faild, returned)
  const totalSoldExpr = sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)`;
  const topProductRows = await db
    .select({
      product_id: products.id,
      name: products.name,
      image: products.image,
      price: products.price,
      total_sold: totalSoldExpr,
      total_revenue: sql<string>`COALESCE(SUM(${orderItems.final_price}), 0)`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.order_id, orders.id))
    .innerJoin(products, eq(orderItems.product_id, products.id))
    .where(validOrdersFilter)
    .groupBy(products.id, products.name, products.image, products.price)
    .orderBy(desc(totalSoldExpr))
    .limit(5);

  const topProducts = topProductRows.map((row) => ({
    id: row.product_id,
    name: getLocalizedText(row.name, lang),
    image: row.image,
    price: Number(Number(row.price || 0).toFixed(2)),
    total_sold: Number(row.total_sold || 0),
    total_revenue: Number(Number(row.total_revenue || 0).toFixed(2)),
  }));

  // 4. Top purchasing customers (highest to lowest) where order != canceled, faild, returned
  const totalSpentExpr = sql<string>`COALESCE(SUM(${orders.final_price}), 0)`;
  const totalOrdersExpr = sql<number>`COUNT(${orders.id})`;
  const topCustomerRows = await db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      email: customers.email,
      image: customers.image,
      total_orders: totalOrdersExpr,
      total_spent: totalSpentExpr,
    })
    .from(orders)
    .innerJoin(customers, eq(orders.customer_id, customers.id))
    .where(validOrdersFilter)
    .groupBy(
      customers.id,
      customers.name,
      customers.phone,
      customers.email,
      customers.image
    )
    .orderBy(desc(totalSpentExpr), desc(totalOrdersExpr))
    .limit(10);

  const topCustomers = topCustomerRows.map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    image: row.image,
    total_orders: Number(row.total_orders || 0),
    total_spent: Number(Number(row.total_spent || 0).toFixed(2)),
  }));

  // 5. Total counts for categories, products, and brands
  const [[categoriesCountRow], [productsCountRow], [brandsCountRow]] = await Promise.all([
    db.select({ total: sql<number>`COUNT(*)` }).from(categories),
    db.select({ total: sql<number>`COUNT(*)` }).from(products),
    db.select({ total: sql<number>`COUNT(*)` }).from(brands),
  ]);

  return SuccessResponse(res, {
    filter: {
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
    },
    counts: {
      categories: Number(categoriesCountRow?.total || 0),
      products: Number(productsCountRow?.total || 0),
      brands: Number(brandsCountRow?.total || 0),
    },
    orders_by_status: ordersByStatus,
    monthly_revenue: monthlyRevenue,
    top_products: topProducts,
    top_customers: topCustomers,
  });
}
