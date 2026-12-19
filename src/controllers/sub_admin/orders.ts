import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, isNotNull, like, lte, ne, or, sql, SQL } from "drizzle-orm";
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
import { BoostaShippingStatus } from "../../models/tenant/orders";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getGoogleMapsUrl, getLocalizedText } from "../../utils/localization";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";
import { parseValueIds } from "../../utils/pricing";
import { incrementProductSellerCountForOrder } from "../../services/orderConfirmationService";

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
  | "confirmed"
  | "approve" 
  | "canceled"
  | "returned"
  | "out_for_deliver"
  | "delivered";

const VISIBLE_ORDER_STATUSES: VisibleOrderStatus[] = [
  "pending",
  "confirmed",
  "approve", 
  "canceled",
  "returned",
  "out_for_deliver",
  "delivered",
];

// Shared handler for fetching orders with search, filters, and mandatory exclusion of "faild" orders
async function fetchOrdersWithFilters(
  req: Request,
  res: Response,
  forcedStatus?: VisibleOrderStatus,
  onlyRated = false
) {
  const db = req.db;
  const lang = String(req.query.lang).trim();
  const statusFilter = forcedStatus ?? (req.query.status as VisibleOrderStatus | undefined);
  const dateFrom = typeof req.query.date_from === "string" ? req.query.date_from.trim() : "";
  const dateTo = typeof req.query.date_to === "string" ? req.query.date_to.trim() : "";
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const customerId = typeof req.query.customer_id === "string" ? req.query.customer_id.trim() : "";
  const paymentMethod =
    typeof req.query.payment_method === "string" ? req.query.payment_method.trim() : "";
  const paymentMethodId =
    typeof req.query.payment_method_id === "string" ? req.query.payment_method_id.trim() : "";

  const { page, limit, offset } = getPaginationParams(req);

  // Never expose "faild" orders in admin fetches; old order APIs return online orders only
  const conditions: SQL[] = [ne(orders.status, "faild"), eq(orders.type, "online")];
  if (statusFilter) {
    conditions.push(eq(orders.status, statusFilter));
  }
  if (onlyRated) {
    conditions.push(isNotNull(orders.rate));
  }
  if (dateFrom) {
    conditions.push(gte(orders.createdAt, parseDateBound(dateFrom, "start")));
  }
  if (dateTo) {
    conditions.push(lte(orders.createdAt, parseDateBound(dateTo, "end")));
  }
  if (customerId) {
    conditions.push(eq(orders.customer_id, customerId));
  }
  if (paymentMethod) {
    conditions.push(eq(orders.payment_method, paymentMethod));
  }
  if (paymentMethodId) {
    conditions.push(eq(orders.payment_method_id, paymentMethodId));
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

  const whereClause = and(...conditions);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(orders)
    .leftJoin(customers, eq(orders.customer_id, customers.id))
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
    ...(onlyRated
      ? {
          rate: row.rate !== null ? Number(row.rate) : null,
          comment: row.comment ?? null,
        }
      : {}),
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

// 1. Fetch All Visible Orders (excludes "faild")
export async function getAllOrders(req: Request, res: Response) {
  return fetchOrdersWithFilters(req, res);
}

// 1.0 Fetch Rated Orders (rate IS NOT NULL, excludes "faild")
export async function getRatedOrders(req: Request, res: Response) {
  return fetchOrdersWithFilters(req, res, undefined, true);
}

// 1.1 Dedicated Status-Filtered Order Endpoints
export async function getPendingOrders(req: Request, res: Response) {
  return fetchOrdersWithFilters(req, res, "pending");
}

export async function getConfirmedOrders(req: Request, res: Response) {
  return fetchOrdersWithFilters(req, res, "confirmed");
}

export async function getApprovedOrders(req: Request, res: Response) {
  return fetchOrdersWithFilters(req, res, "approve");
}

// export async function getRejectedOrders(req: Request, res: Response) {
//   return fetchOrdersWithFilters(req, res, "reject");
// }

export async function getCanceledOrders(req: Request, res: Response) {
  return fetchOrdersWithFilters(req, res, "canceled");
}

export async function getReturnedOrders(req: Request, res: Response) {
  return fetchOrdersWithFilters(req, res, "returned");
}

export async function getOutForDeliverOrders(req: Request, res: Response) {
  return fetchOrdersWithFilters(req, res, "out_for_deliver");
}

export async function getDeliveredOrders(req: Request, res: Response) {
  return fetchOrdersWithFilters(req, res, "delivered");
}

// 1.2 Order Counts by Visible Statuses (excludes "faild")
export async function getOrderStatusCounts(req: Request, res: Response) {
  const db = req.db;

  const rows = await db
    .select({
      status: orders.status,
      total: sql<number>`count(*)`,
    })
    .from(orders)
    .where(and(inArray(orders.status, VISIBLE_ORDER_STATUSES), eq(orders.type, "online")))
    .groupBy(orders.status);

  const counts: Record<VisibleOrderStatus, number> = {
    pending: 0,
    confirmed: 0,
    approve: 0, 
    canceled: 0,
    returned: 0,
    out_for_deliver: 0,
    delivered: 0,
  };

  for (const row of rows) {
    if (row.status in counts) {
      counts[row.status as VisibleOrderStatus] = Number(row.total || 0);
    }
  }

  return SuccessResponse(res, { counts }, 200);
}

// 2. Unpaginated Filter Lists for Orders (payment_methods localized by ?lang=, customers id/name/phone)
export async function getOrderLists(req: Request, res: Response) {
  const db = req.db;
  const lang = typeof req.query.lang === "string" ? req.query.lang.trim() : undefined;

  const paymentMethodsRaw = await db
    .select({
      id: paymentMethods.id,
      name: paymentMethods.name,
    })
    .from(paymentMethods);

  const paymentMethodsList = paymentMethodsRaw.map((pm) => ({
    id: pm.id,
    name: getLocalizedText(pm.name, lang),
  }));

  const customersList = await db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
    })
    .from(customers);

  return SuccessResponse(
    res,
    {
      payment_methods: paymentMethodsList,
      customers: customersList,
    },
    200
  );
}

// 3. Get Order By ID with exact fields, address + map link, and products + attributes/values
export async function getOrderById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = String(req.query.lang).trim();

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
    .where(and(eq(orders.id, id), ne(orders.status, "faild"), eq(orders.type, "online")))
    .limit(1);

  if (!row) throw new NotFound("Order not found");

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
    .where(eq(orderItems.order_id, id));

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

  const formattedProducts = items.map((item) => {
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
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        products: formattedProducts,
      },
    },
    200
  );
}

// 4. Update Order Status (requires reject_reason when status is canceled or reject)
export async function updateOrderStatus(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { status, reject_reason } = req.body as {
    status:
      | "pending"
      | "confirmed"
      | "approve" 
      | "faild"
      | "canceled"
      | "returned"
      | "out_for_deliver"
      | "delivered";
    reject_reason?: string | null;
  };

  const trimmedReason = typeof reject_reason === "string" ? reject_reason.trim() : "";
  if ((status === "canceled") && !trimmedReason) {
    throw new BadRequest("reject_reason is required when status is canceled or reject");
  }

  const [existing] = await db
    .select({ id: orders.id, status: orders.status })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);

  if (!existing) throw new NotFound("Order not found");

  if (status === "pending") {
    throw new BadRequest("Cannot change order status to pending");
  }

  if (status === "confirmed" && existing.status !== "pending") {
    throw new BadRequest("Only pending orders can be changed to confirmed");
  }

  const resolvedRejectReason =
    status === "canceled" ? trimmedReason : null;

  await db
    .update(orders)
    .set({
      status,
      reject_reason: resolvedRejectReason,
    })
    .where(eq(orders.id, id));

  if (status === "approve" && existing.status !== "approve") {
    await incrementProductSellerCountForOrder(db, id);
  }

  return SuccessResponse(
    res,
    {
      message: "Order status updated successfully",
      status,
      reject_reason: resolvedRejectReason,
    },
    200
  );
}

// 5. Update Order Shipping Status (Boosta delivery statuses)
export async function updateOrderShippingStatus(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { shiping_status } = req.body as { shiping_status: BoostaShippingStatus };

  const [existing] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);

  if (!existing) throw new NotFound("Order not found");

  await db
    .update(orders)
    .set({ shiping_status })
    .where(eq(orders.id, id));

  return SuccessResponse(
    res,
    {
      message: "Order shipping status updated successfully",
      shiping_status,
    },
    200
  );
}
