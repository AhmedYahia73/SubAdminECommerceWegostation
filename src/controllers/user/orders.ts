import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, like, lte, ne, or, sql, SQL } from "drizzle-orm";
import {
  addresses,
  attributes,
  cities,
  customers,
  orderItems,
  orders,
  paymentMethods,
  products,
  values,
  zones,
} from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getGoogleMapsUrl, getLocalizedText } from "../../utils/localization";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";
import { parseValueIds } from "../../utils/pricing";

function resolveReceiptLink(req: Request, receipt: string | null): string | null {
  if (!receipt) return null;
  if (receipt.startsWith("http://") || receipt.startsWith("https://")) {
    return receipt;
  }
  const clean = receipt.startsWith("/") ? receipt.slice(1) : receipt;
  return `${req.protocol}://${req.get("host")}/${clean}`;
}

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

type VisibleOrderStatus =
  | "pending"
  | "approve"
  | "reject"
  | "canceled"
  | "returned"
  | "out_for_deliver"
  | "delivered";

/**
 * Fetch paginated order history for the authenticated customer (excludes "faild" orders).
 */
export async function getCustomerOrders(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const lang = extractLang(req);
  const statusFilter = req.query.status as VisibleOrderStatus | undefined;
  const dateFrom = typeof req.query.date_from === "string" ? req.query.date_from.trim() : "";
  const dateTo = typeof req.query.date_to === "string" ? req.query.date_to.trim() : "";
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const paymentMethod =
    typeof req.query.payment_method === "string" ? req.query.payment_method.trim() : "";
  const paymentMethodId =
    typeof req.query.payment_method_id === "string" ? req.query.payment_method_id.trim() : "";

  const { page, limit, offset } = getPaginationParams(req);

  // Scope strictly to the logged-in customer and exclude "faild" orders
  const conditions: SQL[] = [eq(orders.customer_id, customerId), ne(orders.status, "faild")];

  if (statusFilter) {
    conditions.push(eq(orders.status, statusFilter));
  }
  if (dateFrom) {
    conditions.push(gte(orders.createdAt, parseDateBound(dateFrom, "start")));
  }
  if (dateTo) {
    conditions.push(lte(orders.createdAt, parseDateBound(dateTo, "end")));
  }
  if (paymentMethod) {
    conditions.push(eq(orders.payment_method, paymentMethod));
  }
  if (paymentMethodId) {
    conditions.push(eq(orders.payment_method_id, paymentMethodId));
  }
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(sql`CAST(${orders.order_number} AS CHAR) LIKE ${pattern}`);
  }

  const whereClause = and(...conditions);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(orders)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select({
      id: orders.id,
      order_number: orders.order_number,
      price: orders.price,
      discount: orders.discount,
      tax: orders.tax,
      final_price: orders.final_price,
      shiping_price: orders.shiping_price,
      payment_method_id: orders.payment_method_id,
      payment_method_name: paymentMethods.name,
      payment_method: orders.payment_method,
      transaction_id: orders.transaction_id,
      receipt: orders.receipt,
      is_guest: orders.is_guest,
      order_customer_name: orders.customer_name,
      order_customer_phone: orders.customer_phone,
      customer_id: orders.customer_id,
      customer_name: customers.name,
      customer_phone: customers.phone,
      status: orders.status,
      reject_reason: orders.reject_reason,
      shiping: orders.shiping,
      shiping_status: orders.shiping_status,
      shipping_tracking_number: orders.shipping_tracking_number,
      rate: orders.rate,
      comment: orders.comment,
      createdAt: orders.createdAt,
      updatedAt: orders.updatedAt,
    })
    .from(orders)
    .leftJoin(paymentMethods, eq(orders.payment_method_id, paymentMethods.id))
    .leftJoin(customers, eq(orders.customer_id, customers.id))
    .where(whereClause)
    .orderBy(desc(orders.createdAt))
    .limit(limit)
    .offset(offset);

  const formatted = rows.map((row) => ({
    id: row.id,
    order_number: row.order_number,
    price: Number(row.price),
    discount: Number(row.discount),
    tax: Number(row.tax),
    final_price: Number(row.final_price),
    shiping_price: Number(row.shiping_price),
    payment_method: row.payment_method,
    transaction_id: row.transaction_id ?? null,
    payment_method_details: row.payment_method_id
      ? {
          id: row.payment_method_id,
          name: getLocalizedText(row.payment_method_name, lang),
        }
      : null,
    receipt: resolveReceiptLink(req, row.receipt),
    customer_id: row.customer_id ?? null,
    customer_name: row.is_guest ? row.order_customer_name : row.customer_name ?? null,
    customer_phone: row.is_guest ? row.order_customer_phone : row.customer_phone ?? null,
    status: row.status,
    reject_reason: row.reject_reason ?? null,
    is_guest: row.is_guest,
    shiping: row.shiping,
    shiping_status: row.shiping_status ?? null,
    shipping_tracking_number: row.shipping_tracking_number ?? null,
    rate: row.rate !== null ? Number(row.rate) : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));

  return SuccessResponse(
    res,
    {
      orders: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

/**
 * Shared helper to fetch and localize order items with their attributes/values.
 */
async function fetchFormattedOrderProducts(
  db: Request["db"],
  orderId: string,
  lang?: string
) {
  const items = await db
    .select({
      product_id: orderItems.product_id,
      product_name: products.name,
      price: orderItems.price,
      discount: orderItems.discount,
      tax: orderItems.tax,
      final_price: orderItems.final_price,
      quantity: orderItems.quantity,
      value_ids: orderItems.value_ids,
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.product_id, products.id))
    .where(eq(orderItems.order_id, orderId));

  const allValueIds = Array.from(
    new Set(items.flatMap((item) => parseValueIds(item.value_ids)))
  );

  const valueAttrRows =
    allValueIds.length > 0
      ? await db
          .select({
            value_id: values.id,
            value_name: values.name,
            attribute_id: attributes.id,
            attribute_name: attributes.name,
          })
          .from(values)
          .innerJoin(attributes, eq(values.attribute_id, attributes.id))
          .where(inArray(values.id, allValueIds))
      : [];

  const valueAttrMap = new Map(valueAttrRows.map((v) => [v.value_id, v]));

  return items.map((item) => {
    const valIds = parseValueIds(item.value_ids);
    return {
      id: item.product_id,
      name: getLocalizedText(item.product_name, lang),
      price: Number(item.price),
      discount: Number(item.discount),
      tax: Number(item.tax),
      final_price: Number(item.final_price),
      quantity: item.quantity,
      attributes: valIds.map((valId) => {
        const joined = valueAttrMap.get(valId);
        return {
          id: joined?.attribute_id || "",
          name: getLocalizedText(joined?.attribute_name, lang),
          value: {
            id: valId,
            name: getLocalizedText(joined?.value_name, lang),
          },
        };
      }),
    };
  });
}

/**
 * Track an order by `order_number`.
 * - Public (unauthenticated): MUST match the full `order_number` exactly.
 * - Authenticated customer: matches exact `order_number` OR partial `order_number` for their own orders.
 */
export async function trackOrder(req: Request, res: Response) {
  const db = req.db;
  const orderNumber = String(req.params.order_number || "").trim();
  const lang = extractLang(req);
  const authenticatedCustomerId = req.user?.id;

  if (!orderNumber) {
    throw new BadRequest("order_number is required");
  }

  const searchCondition = authenticatedCustomerId
    ? or(
        eq(orders.order_number, orderNumber),
        and(
          eq(orders.customer_id, authenticatedCustomerId),
          like(orders.order_number, `%${orderNumber}%`)
        )
      )!
    : eq(orders.order_number, orderNumber);

  const [row] = await db
    .select({
      id: orders.id,
      order_number: orders.order_number,
      price: orders.price,
      discount: orders.discount,
      tax: orders.tax,
      final_price: orders.final_price,
      shiping_price: orders.shiping_price,
      payment_method_id: orders.payment_method_id,
      payment_method_name: paymentMethods.name,
      payment_method: orders.payment_method,
      customer_id: orders.customer_id,
      status: orders.status,
      reject_reason: orders.reject_reason,
      shiping: orders.shiping,
      shiping_status: orders.shiping_status,
      shipping_tracking_number: orders.shipping_tracking_number,
      createdAt: orders.createdAt,
      updatedAt: orders.updatedAt,
    })
    .from(orders)
    .leftJoin(paymentMethods, eq(orders.payment_method_id, paymentMethods.id))
    .where(and(searchCondition, ne(orders.status, "faild")))
    .orderBy(desc(orders.createdAt))
    .limit(1);

  if (!row) {
    throw new NotFound("Order not found");
  }

  const formattedProducts = await fetchFormattedOrderProducts(db, row.id, lang);

  return SuccessResponse(
    res,
    {
      order: {
        id: row.id,
        order_number: row.order_number,
        price: Number(row.price),
        discount: Number(row.discount),
        tax: Number(row.tax),
        final_price: Number(row.final_price),
        shiping_price: Number(row.shiping_price),
        payment_method: row.payment_method,
        payment_method_details: row.payment_method_id
          ? {
              id: row.payment_method_id,
              name: getLocalizedText(row.payment_method_name, lang),
            }
          : null,
        status: row.status,
        reject_reason: row.reject_reason ?? null,
        shiping: row.shiping,
        shiping_status: row.shiping_status ?? null,
        shipping_tracking_number: row.shipping_tracking_number ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        products: formattedProducts,
      },
    },
    200
  );
}

/**
 * Fetch a single order by order_number (or UUID ID) for the authenticated customer with address + map link and products/attributes.
 */
export async function getCustomerOrderById(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const identifier = String(req.params.id || "").trim();
  const lang = extractLang(req);

  const [row] = await db
    .select({
      id: orders.id,
      order_number: orders.order_number,
      price: orders.price,
      discount: orders.discount,
      tax: orders.tax,
      final_price: orders.final_price,
      shiping_price: orders.shiping_price,
      payment_method_id: orders.payment_method_id,
      payment_method_name: paymentMethods.name,
      payment_method: orders.payment_method,
      transaction_id: orders.transaction_id,
      receipt: orders.receipt,
      is_guest: orders.is_guest,
      order_customer_name: orders.customer_name,
      order_customer_phone: orders.customer_phone,
      customer_id: orders.customer_id,
      customer_name: customers.name,
      customer_phone: customers.phone,
      status: orders.status,
      reject_reason: orders.reject_reason,
      shiping: orders.shiping,
      shiping_status: orders.shiping_status,
      shipping_tracking_number: orders.shipping_tracking_number,
      rate: orders.rate,
      comment: orders.comment,
      createdAt: orders.createdAt,
      updatedAt: orders.updatedAt,
      city_id: cities.id,
      city_name: cities.name,
      zone_id: zones.id,
      zone_name: zones.name,
      building_num: addresses.building_num,
      floor: addresses.floor,
      address_text: addresses.address,
      street: addresses.street,
      lat: addresses.lat,
      lng: addresses.lng,
      additional_data: addresses.additional_data,
    })
    .from(orders)
    .leftJoin(paymentMethods, eq(orders.payment_method_id, paymentMethods.id))
    .leftJoin(customers, eq(orders.customer_id, customers.id))
    .leftJoin(addresses, eq(orders.address_id, addresses.id))
    .leftJoin(cities, eq(addresses.city_id, cities.id))
    .leftJoin(zones, eq(addresses.zone_id, zones.id))
    .where(
      and(
        or(eq(orders.order_number, identifier), eq(orders.id, identifier)),
        eq(orders.customer_id, customerId),
        ne(orders.status, "faild")
      )
    )
    .limit(1);

  if (!row) throw new NotFound("Order not found");

  const formattedProducts = await fetchFormattedOrderProducts(db, row.id, lang);

  return SuccessResponse(
    res,
    {
      order: {
        id: row.id,
        order_number: row.order_number,
        price: Number(row.price),
        discount: Number(row.discount),
        tax: Number(row.tax),
        final_price: Number(row.final_price),
        shiping_price: Number(row.shiping_price),
        payment_method: row.payment_method,
        transaction_id: row.transaction_id ?? null,
        payment_method_details: row.payment_method_id
          ? {
              id: row.payment_method_id,
              name: getLocalizedText(row.payment_method_name, lang),
            }
          : null,
        receipt: resolveReceiptLink(req, row.receipt),
        customer_id: row.customer_id ?? null,
        customer_name: row.is_guest ? row.order_customer_name : row.customer_name ?? null,
        customer_phone: row.is_guest ? row.order_customer_phone : row.customer_phone ?? null,
        address: {
          city: row.city_id
            ? { id: row.city_id, name: getLocalizedText(row.city_name, lang) }
            : null,
          zone: row.zone_id
            ? { id: row.zone_id, name: getLocalizedText(row.zone_name, lang) }
            : null,
          building_num: row.building_num,
          floor: row.floor,
          address: row.address_text,
          street: row.street,
          lat: row.lat,
          lng: row.lng,
          additional_data: row.additional_data,
          map_url: getGoogleMapsUrl(row.lat, row.lng),
        },
        status: row.status,
        reject_reason: row.reject_reason ?? null,
        is_guest: row.is_guest,
        shiping: row.shiping,
        shiping_status: row.shiping_status ?? null,
        shipping_tracking_number: row.shipping_tracking_number ?? null,
        rate: row.rate !== null ? Number(row.rate) : null,
        comment: row.comment ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        products: formattedProducts,
      },
    },
    200
  );
}

/**
 * Rate and optionally comment on a delivered order belonging to the authenticated customer.
 */
export async function rateCustomerOrder(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const { order_id, rate, comment } = req.body as {
    order_id: string;
    rate: number;
    comment?: string | null;
  };

  const [order] = await db
    .select({
      id: orders.id,
      status: orders.status,
      comment: orders.comment,
    })
    .from(orders)
    .where(and(eq(orders.id, order_id), eq(orders.customer_id, customerId), ne(orders.status, "faild")))
    .limit(1);

  if (!order) {
    throw new NotFound("Order not found");
  }

  if (order.status !== "delivered") {
    throw new BadRequest("Only delivered orders can be rated");
  }

  const nextComment = comment !== undefined ? comment : order.comment;

  await db
    .update(orders)
    .set({
      rate: Number(rate).toFixed(2),
      comment: nextComment ?? null,
    })
    .where(eq(orders.id, order_id));

  return SuccessResponse(
    res,
    {
      message: "Order rated successfully",
      order: {
        id: order.id,
        rate: Number(rate),
        comment: nextComment ?? null,
      },
    },
    200
  );
}
