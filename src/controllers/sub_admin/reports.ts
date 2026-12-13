import { Request, Response } from "express";
import { and, asc, desc, eq, gte, inArray, lte, notInArray, sql, SQL } from "drizzle-orm";
import {
  categories,
  orderItems,
  orders,
  paymentMethods,
  products,
  productValues,
  refunds,
  values,
} from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";

const EXCLUDED_ORDER_STATUSES = ["canceled", "faild", "returned"] as const;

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

function resolveOptionalDateConditions(
  req: Request,
  dateColumn: typeof orders.createdAt | typeof refunds.createdAt = orders.createdAt
): SQL[] {
  const rawFrom = typeof req.query.from === "string" ? req.query.from.trim() : "";
  const rawTo = typeof req.query.to === "string" ? req.query.to.trim() : "";

  const fromDate = rawFrom ? parseDateBound(rawFrom, "start") : undefined;
  const toDate = rawTo ? parseDateBound(rawTo, "end") : undefined;

  if (fromDate && toDate && fromDate > toDate) {
    throw new BadRequest("'from' date cannot be greater than 'to' date");
  }

  const conditions: SQL[] = [];
  if (fromDate) {
    conditions.push(gte(dateColumn, fromDate));
  }
  if (toDate) {
    conditions.push(lte(dateColumn, toDate));
  }
  return conditions;
}

// 1. Sales product report (grouped by product, filterable by category_id, from, to, order_quantity, order_price)
export async function getSalesProductReport(req: Request, res: Response) {
  const db = req.db;
  const lang = String(req.query.lang).trim();
  const categoryId =
    typeof req.query.category_id === "string" ? req.query.category_id.trim() : "";
  const orderQuantity = req.query.order_quantity as "asc" | "desc" | undefined;
  const orderPrice = req.query.order_price as "asc" | "desc" | undefined;
  const { page, limit, offset } = getPaginationParams(req);

  const conditions: SQL[] = [
    notInArray(orders.status, [...EXCLUDED_ORDER_STATUSES]),
    ...resolveOptionalDateConditions(req),
  ];

  if (categoryId) {
    conditions.push(eq(products.category_id, categoryId));
  }

  const whereClause = and(...conditions);

  const [countResult] = await db
    .select({ total: sql<number>`COUNT(DISTINCT ${products.id})` })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.order_id, orders.id))
    .innerJoin(products, eq(orderItems.product_id, products.id))
    .where(whereClause);

  const total = Number(countResult?.total || 0);

  const sumQuantityExpr = sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)`;
  const sumPriceExpr = sql<string>`COALESCE(SUM(${orderItems.final_price}), 0)`;

  const orderByClauses: SQL[] = [];
  if (orderQuantity === "asc") {
    orderByClauses.push(asc(sumQuantityExpr));
  } else if (orderQuantity === "desc") {
    orderByClauses.push(desc(sumQuantityExpr));
  }

  if (orderPrice === "asc") {
    orderByClauses.push(asc(sumPriceExpr));
  } else if (orderPrice === "desc") {
    orderByClauses.push(desc(sumPriceExpr));
  }

  if (orderByClauses.length === 0) {
    orderByClauses.push(desc(sumQuantityExpr));
  }

  const rows = await db
    .select({
      product_id: products.id,
      product_name: products.name,
      category_name: categories.name,
      sum_quantity: sumQuantityExpr,
      sum_price: sumPriceExpr,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.order_id, orders.id))
    .innerJoin(products, eq(orderItems.product_id, products.id))
    .leftJoin(categories, eq(products.category_id, categories.id))
    .where(whereClause)
    .groupBy(products.id, products.name, categories.id, categories.name)
    .orderBy(...orderByClauses)
    .limit(limit)
    .offset(offset);

  const salesProduct = rows.map((row) => ({
    product_id: row.product_id,
    product_name: getLocalizedText(row.product_name, lang),
    category_name: getLocalizedText(row.category_name, lang),
    sum_quantity: Number(row.sum_quantity || 0),
    sum_price: Number(Number(row.sum_price || 0).toFixed(2)),
  }));

  return SuccessResponse(res, {
    sales_product: salesProduct,
    pagination: buildPaginationMeta(total, page, limit),
  });
}

// 2. Categories selection for reports (id & localized name)
export async function getReportCategoriesSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = String(req.query.lang).trim();

  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
    })
    .from(categories);

  const formatted = rows.map((row) => ({
    id: row.id,
    name: getLocalizedText(row.name, lang),
  }));

  return SuccessResponse(res, { categories: formatted });
}

// 3. Sales product variants report (grouped by matching value_ids sets for a given product_id)
export async function getSalesProductVariantsReport(req: Request, res: Response) {
  const db = req.db;
  const lang = String(req.query.lang).trim();
  const productId = String(req.query.product_id).trim();

  const [productRow] = await db
    .select({
      id: products.id,
      name: products.name,
    })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);

  if (!productRow) {
    throw new NotFound("Product not found");
  }

  const productName = getLocalizedText(productRow.name, lang);

  const conditions: SQL[] = [
    eq(orderItems.product_id, productId),
    notInArray(orders.status, [...EXCLUDED_ORDER_STATUSES]),
    ...resolveOptionalDateConditions(req),
  ];

  const itemRows = await db
    .select({
      value_ids: orderItems.value_ids,
      quantity: orderItems.quantity,
      final_price: orderItems.final_price,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.order_id, orders.id))
    .where(and(...conditions));

  const groupMap = new Map<
    string,
    { valueIds: string[]; sum_quantity: number; sum_price: number }
  >();
  const allValueIdSet = new Set<string>();

  for (const row of itemRows) {
    const parsed = parseJsonIfNeeded(row.value_ids);
    const rawIds: string[] = Array.isArray(parsed) ? parsed.map(String) : [];
    const normalizedIds = [...rawIds].sort();
    const key = JSON.stringify(normalizedIds);

    for (const vid of normalizedIds) {
      allValueIdSet.add(vid);
    }

    const existing = groupMap.get(key);
    const qty = Number(row.quantity || 0);
    const price = Number(row.final_price || 0);

    if (existing) {
      existing.sum_quantity += qty;
      existing.sum_price += price;
    } else {
      groupMap.set(key, {
        valueIds: normalizedIds,
        sum_quantity: qty,
        sum_price: price,
      });
    }
  }

  const valueNameMap = new Map<string, string>();
  const allValueIds = Array.from(allValueIdSet);

  if (allValueIds.length > 0) {
    const valueRows = await db
      .select({
        id: values.id,
        name: values.name,
      })
      .from(values)
      .where(inArray(values.id, allValueIds));

    for (const valRow of valueRows) {
      valueNameMap.set(valRow.id, getLocalizedText(valRow.name, lang));
    }
  }

  const variants = Array.from(groupMap.values())
    .map((group) => ({
      product_name: productName,
      values: group.valueIds
        .map((vid) => valueNameMap.get(vid) ?? "")
        .filter((name) => name.length > 0),
      sum_quantity: group.sum_quantity,
      sum_price: Number(group.sum_price.toFixed(2)),
    }))
    .sort((a, b) => b.sum_quantity - a.sum_quantity);

  return SuccessResponse(res, { variants });
}

// 4. Payment method sales report (grouped by localized payment_method_id name or fallback payment_method)
export async function getPaymentMethodSalesReport(req: Request, res: Response) {
  const db = req.db;
  const lang = String(req.query.lang).trim();

  const conditions: SQL[] = [
    notInArray(orders.status, [...EXCLUDED_ORDER_STATUSES]),
    ...resolveOptionalDateConditions(req),
  ];

  const rows = await db
    .select({
      payment_method_id: orders.payment_method_id,
      payment_method: orders.payment_method,
      pm_name: paymentMethods.name,
      sum_final_price: sql<string>`COALESCE(SUM(${orders.final_price}), 0)`,
    })
    .from(orders)
    .leftJoin(paymentMethods, eq(orders.payment_method_id, paymentMethods.id))
    .where(and(...conditions))
    .groupBy(orders.payment_method_id, paymentMethods.name, orders.payment_method);

  const totalsByMethodKey = new Map<
    string,
    { payment_method_name: string; total: number }
  >();

  for (const row of rows) {
    const rawName =
      row.payment_method_id && row.pm_name
        ? getLocalizedText(row.pm_name, lang)
        : row.payment_method;

    const displayName = (rawName || "").trim();
    if (!displayName) continue;

    const normalizedKey = displayName.toLowerCase();
    const amount = Number(row.sum_final_price || 0);
    const existing = totalsByMethodKey.get(normalizedKey);

    if (existing) {
      existing.total += amount;
    } else {
      totalsByMethodKey.set(normalizedKey, {
        payment_method_name: displayName,
        total: amount,
      });
    }
  }

  const paymentMethodSales = Array.from(totalsByMethodKey.values())
    .map((entry) => ({
      payment_method_name: entry.payment_method_name,
      sum_final_price: Number(entry.total.toFixed(2)),
    }))
    .sort((a, b) => b.sum_final_price - a.sum_final_price);

  return SuccessResponse(res, { payment_method_sales: paymentMethodSales });
}

// 5. Overall sales summary report (sum price, discount, tax, shiping_price, final_price, total_refund)
export async function getSalesReport(req: Request, res: Response) {
  const db = req.db;

  const orderConditions: SQL[] = [
    notInArray(orders.status, [...EXCLUDED_ORDER_STATUSES]),
    ...resolveOptionalDateConditions(req, orders.createdAt),
  ];

  const refundConditions: SQL[] = resolveOptionalDateConditions(req, refunds.createdAt);

  const [[row], [refundRow]] = await Promise.all([
    db
      .select({
        sum_price: sql<string>`COALESCE(SUM(${orders.price}), 0)`,
        sum_discount: sql<string>`COALESCE(SUM(${orders.discount}), 0)`,
        sum_tax: sql<string>`COALESCE(SUM(${orders.tax}), 0)`,
        sum_shiping_price: sql<string>`COALESCE(SUM(${orders.shiping_price}), 0)`,
        sum_final_price: sql<string>`COALESCE(SUM(${orders.final_price}), 0)`,
      })
      .from(orders)
      .where(and(...orderConditions)),
    db
      .select({
        total_refund: sql<string>`COALESCE(SUM(${refunds.final_price}), 0)`,
      })
      .from(refunds)
      .where(refundConditions.length > 0 ? and(...refundConditions) : undefined),
  ]);

  return SuccessResponse(res, {
    sales: {
      sum_price: Number(Number(row?.sum_price || 0).toFixed(2)),
      sum_discount: Number(Number(row?.sum_discount || 0).toFixed(2)),
      sum_tax: Number(Number(row?.sum_tax || 0).toFixed(2)),
      sum_shiping_price: Number(Number(row?.sum_shiping_price || 0).toFixed(2)),
      sum_final_price: Number(Number(row?.sum_final_price || 0).toFixed(2)),
      total_refund: Number(Number(refundRow?.total_refund || 0).toFixed(2)),
    },
  });
}

// 6. Product stock report (from low to high; uses product_values.quantity when variants exist, else products.stock)
export async function getProductStockReport(req: Request, res: Response) {
  const db = req.db;
  const lang = String(req.query.lang).trim();
  const categoryId =
    typeof req.query.category_id === "string" ? req.query.category_id.trim() : "";
  const productId =
    typeof req.query.product_id === "string" ? req.query.product_id.trim() : "";
  const { page, limit, offset } = getPaginationParams(req);

  const conditions: SQL[] = [];
  if (categoryId) {
    conditions.push(eq(products.category_id, categoryId));
  }
  if (productId) {
    conditions.push(eq(products.id, productId));
  }

  const productRows = await db
    .select({
      id: products.id,
      name: products.name,
      stock: products.stock,
    })
    .from(products)
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  if (productRows.length === 0) {
    return SuccessResponse(res, {
      products_stock: [],
      pagination: buildPaginationMeta(0, page, limit),
    });
  }

  const productIds = productRows.map((p) => p.id);
  const variantRows = await db
    .select({
      id: productValues.id,
      product_id: productValues.product_id,
      value_ids: productValues.value_ids,
      quantity: productValues.quantity,
    })
    .from(productValues)
    .where(inArray(productValues.product_id, productIds));

  const variantsByProduct = new Map<string, typeof variantRows>();
  for (const variant of variantRows) {
    const list = variantsByProduct.get(variant.product_id) ?? [];
    list.push(variant);
    variantsByProduct.set(variant.product_id, list);
  }

  type StockEntry = {
    id: string;
    product_id: string;
    rawProductName: unknown;
    valueIds: string[];
    stock: number;
  };

  const entries: StockEntry[] = [];
  for (const product of productRows) {
    const productVariants = variantsByProduct.get(product.id);
    if (productVariants && productVariants.length > 0) {
      for (const variant of productVariants) {
        const parsed = parseJsonIfNeeded(variant.value_ids);
        const valueIds = Array.isArray(parsed) ? parsed.map(String) : [];
        entries.push({
          id: variant.id,
          product_id: product.id,
          rawProductName: product.name,
          valueIds,
          stock: Number(variant.quantity || 0),
        });
      }
    } else {
      entries.push({
        id: product.id,
        product_id: product.id,
        rawProductName: product.name,
        valueIds: [],
        stock: Number(product.stock || 0),
      });
    }
  }

  entries.sort((a, b) => a.stock - b.stock);

  const total = entries.length;
  const pagedEntries = entries.slice(offset, offset + limit);

  const pagedValueIdSet = new Set<string>();
  for (const entry of pagedEntries) {
    for (const vid of entry.valueIds) {
      pagedValueIdSet.add(vid);
    }
  }

  const valueNameMap = new Map<string, string>();
  const allValueIds = Array.from(pagedValueIdSet);
  if (allValueIds.length > 0) {
    const valueRows = await db
      .select({
        id: values.id,
        name: values.name,
      })
      .from(values)
      .where(inArray(values.id, allValueIds));

    for (const valRow of valueRows) {
      valueNameMap.set(valRow.id, getLocalizedText(valRow.name, lang));
    }
  }

  const productsStock = pagedEntries.map((entry) => {
    const productName = getLocalizedText(entry.rawProductName, lang);
    const valueNames = entry.valueIds
      .map((vid) => valueNameMap.get(vid) ?? "")
      .filter((valName) => valName.length > 0);
    const name =
      valueNames.length > 0 ? `${productName} - ${valueNames.join(" - ")}` : productName;

    return {
      id: entry.id,
      product_id: entry.product_id,
      name,
      stock: entry.stock,
    };
  });

  return SuccessResponse(res, {
    products_stock: productsStock,
    pagination: buildPaginationMeta(total, page, limit),
  });
}

// 7. Lists for product stock report filters (localized categories & products)
export async function getProductStockLists(req: Request, res: Response) {
  const db = req.db;
  const lang = String(req.query.lang).trim();
  const categoryId =
    typeof req.query.category_id === "string" ? req.query.category_id.trim() : "";

  const [categoryRows, productRows] = await Promise.all([
    db
      .select({
        id: categories.id,
        name: categories.name,
      })
      .from(categories),
    db
      .select({
        id: products.id,
        name: products.name,
      })
      .from(products)
      .where(categoryId ? eq(products.category_id, categoryId) : undefined),
  ]);

  return SuccessResponse(res, {
    categories: categoryRows.map((row) => ({
      id: row.id,
      name: getLocalizedText(row.name, lang),
    })),
    products: productRows.map((row) => ({
      id: row.id,
      name: getLocalizedText(row.name, lang),
    })),
  });
}
