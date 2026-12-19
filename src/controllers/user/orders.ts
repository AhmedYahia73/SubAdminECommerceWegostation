import { Request, Response } from "express";
import fs from "fs/promises";
import { and, desc, eq, gte, inArray, like, lte, ne, or, sql, SQL } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../../models/schema";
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
import { findMatchingVariant, parseValueIds, round2 } from "../../utils/pricing";
import { computeOrderProductTotals } from "../../services/cartSyncService";
import {
  applyStockDeductions,
  assertAggregatedStock,
  restoreStockForOrderItems,
  StockDeduction,
  validateAndPriceBundleOrder,
} from "../../services/bundleOrderService";
import { notifyOrderUpdated } from "../../services/orderConfirmationService";
import { resolveGatewayName } from "../../services/paymentGatewayService";
import { deleteImage, updateImage } from "../../utils/handleImages";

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

  // Scope strictly to the logged-in customer, online orders only, and exclude "faild" orders
  const conditions: SQL[] = [
    eq(orders.customer_id, customerId),
    eq(orders.type, "online"),
    ne(orders.status, "faild"),
  ];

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
    .where(and(searchCondition, eq(orders.type, "online"), ne(orders.status, "faild")))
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

function hasShippingValue(shiping: unknown): boolean {
  if (shiping === undefined || shiping === null || shiping === false || shiping === 0) {
    return false;
  }
  const normalized = String(shiping).trim().toLowerCase();
  return normalized !== "" && normalized !== "false" && normalized !== "0";
}

async function cleanupUploadedFile(req: Request) {
  if (req.file?.path) {
    await fs.unlink(req.file.path).catch(() => undefined);
  }
}

async function fetchCustomerOrderDetails(
  req: Request,
  db: MySql2Database<typeof tenantSchema>,
  customerId: string,
  identifier: string,
  lang?: string
) {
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

  return {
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
  };
}

/**
 * Fetch a single order by order_number (or UUID ID) for the authenticated customer with address + map link and products/attributes.
 */
export async function getCustomerOrderById(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const identifier = String(req.params.id || "").trim();
  const lang = extractLang(req);

  const order = await fetchCustomerOrderDetails(req, db, customerId, identifier, lang);

  return SuccessResponse(res, { order }, 200);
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

/**
 * Edit an order belonging to the authenticated customer while its status is still "pending".
 * Preserves stock accounting, live pricing/taxes/discounts/tiers, shipping & totals, and sends a real-time admin notification.
 */
export async function updateCustomerOrder(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const identifier = String(req.params.id || "").trim();
  const lang = extractLang(req);

  try {
    const {
      status,
      reject_reason,
      items,
      address_id,
      payment_method,
      payment_method_id,
      receipt,
      shiping,
      shiping_price,
    } = req.body as {
      status?: "canceled";
      reject_reason?: string | null;
      items?: Array<{
        product_id?: string;
        bundle_id?: string;
        value_ids?: string[];
        quantity: number;
      }>;
      address_id?: string;
      payment_method?: string;
      payment_method_id?: string | null;
      receipt?: string | null;
      shiping?: boolean | string | number | null;
      shiping_price?: number | null;
    };

    const hasOtherUpdates =
      items !== undefined ||
      address_id !== undefined ||
      payment_method !== undefined ||
      payment_method_id !== undefined ||
      receipt !== undefined ||
      shiping !== undefined ||
      shiping_price !== undefined ||
      Boolean(req.file);

    const hasAnyUpdate = status !== undefined || hasOtherUpdates;

    if (!hasAnyUpdate) {
      throw new BadRequest("At least one field must be provided to update the order");
    }

    const [existingOrder] = await db
      .select()
      .from(orders)
      .where(
        and(
          or(eq(orders.order_number, identifier), eq(orders.id, identifier)),
          eq(orders.customer_id, customerId),
          ne(orders.status, "faild")
        )
      )
      .limit(1);

    if (!existingOrder) {
      throw new NotFound("Order not found");
    }

    if (existingOrder.status !== "pending") {
      throw new BadRequest("Only pending orders can be edited or canceled");
    }

    if (existingOrder.transaction_id || resolveGatewayName(existingOrder.payment_method)) {
      throw new BadRequest("Orders paid via an online payment gateway cannot be edited");
    }

    // Handle customer cancellation of a pending order (restores stock + notifies admin)
    if (status === "canceled") {
      if (hasOtherUpdates) {
        throw new BadRequest("Cannot modify order fields while canceling the order");
      }

      const trimmedReason = typeof reject_reason === "string" ? reject_reason.trim() : "";
      const resolvedRejectReason = trimmedReason || null;

      await db.transaction(async (tx) => {
        const txDb = tx as unknown as MySql2Database<typeof tenantSchema>;
        const existingItems = await txDb
          .select({
            product_id: orderItems.product_id,
            bundle_id: orderItems.bundle_id,
            value_ids: orderItems.value_ids,
            quantity: orderItems.quantity,
          })
          .from(orderItems)
          .where(eq(orderItems.order_id, existingOrder.id));

        await restoreStockForOrderItems(txDb, existingItems);

        await txDb
          .update(orders)
          .set({
            status: "canceled",
            reject_reason: resolvedRejectReason,
          })
          .where(eq(orders.id, existingOrder.id));
      });

      const [canceledOrderRow] = await db
        .select()
        .from(orders)
        .where(eq(orders.id, existingOrder.id))
        .limit(1);

      const [customerRow] = await db
        .select({ name: customers.name })
        .from(customers)
        .where(eq(customers.id, customerId))
        .limit(1);

      if (canceledOrderRow) {
        await notifyOrderUpdated({
          db,
          subdomain: req.subdomain,
          order: canceledOrderRow,
          customerName: customerRow?.name || existingOrder.customer_name || "Customer",
          action: "canceled",
        });
      }

      const canceledOrder = await fetchCustomerOrderDetails(
        req,
        db,
        customerId,
        existingOrder.id,
        lang
      );

      return SuccessResponse(
        res,
        {
          message: "Order canceled successfully",
          order: canceledOrder,
        },
        200
      );
    }

    // 1. Resolve address_id if updated
    let resolvedAddressId = existingOrder.address_id;
    if (address_id !== undefined) {
      const [addr] = await db
        .select({ id: addresses.id })
        .from(addresses)
        .where(and(eq(addresses.id, address_id), eq(addresses.customer_id, customerId)))
        .limit(1);

      if (!addr) {
        throw new NotFound("Address not found");
      }
      resolvedAddressId = addr.id;
    }

    // 2. Resolve shipping & shiping_price
    let resolvedShipping = existingOrder.shiping;
    let resolvedShippingPrice = round2(Number(existingOrder.shiping_price) || 0);

    if (shiping !== undefined) {
      if (hasShippingValue(shiping)) {
        resolvedShipping = typeof shiping === "boolean" ? "true" : String(shiping).trim();
        if (shiping_price !== undefined && shiping_price !== null) {
          resolvedShippingPrice = round2(Number(shiping_price));
        } else if (shiping_price === null || !hasShippingValue(existingOrder.shiping)) {
          throw new BadRequest("shiping_price is required when shiping has a value");
        }
      } else {
        resolvedShipping = null;
        resolvedShippingPrice = 0;
      }
    } else if (shiping_price !== undefined) {
      if (!hasShippingValue(existingOrder.shiping)) {
        throw new BadRequest("shiping must be enabled to set shiping_price");
      }
      if (shiping_price === null) {
        throw new BadRequest("shiping_price cannot be null while shiping is enabled");
      }
      resolvedShippingPrice = round2(Number(shiping_price));
    }

    // 3. Resolve payment_method, payment_method_id & receipt
    let resolvedPaymentMethod = existingOrder.payment_method;
    if (payment_method !== undefined) {
      const trimmedPm = payment_method.trim();
      if (resolveGatewayName(trimmedPm)) {
        throw new BadRequest("Cannot switch to an online payment gateway while editing an order");
      }
      resolvedPaymentMethod = trimmedPm;
    }

    let resolvedPaymentMethodId = existingOrder.payment_method_id;
    if (payment_method_id !== undefined) {
      resolvedPaymentMethodId = payment_method_id ? payment_method_id.trim() : null;
    }

    if (resolvedPaymentMethodId) {
      const [pm] = await db
        .select({ id: paymentMethods.id })
        .from(paymentMethods)
        .where(eq(paymentMethods.id, resolvedPaymentMethodId))
        .limit(1);

      if (!pm) {
        throw new NotFound("Payment method not found");
      }
    }

    let resolvedReceipt = existingOrder.receipt;
    if (req.file) {
      resolvedReceipt = await updateImage(req, req.file, "uploads", existingOrder.receipt);
    } else if (receipt !== undefined) {
      if (receipt && receipt.trim()) {
        resolvedReceipt = await updateImage(req, receipt.trim(), "uploads", existingOrder.receipt);
      } else {
        if (existingOrder.receipt) {
          await deleteImage(existingOrder.receipt);
        }
        resolvedReceipt = null;
      }
    } else if (payment_method_id === null && existingOrder.receipt) {
      await deleteImage(existingOrder.receipt);
      resolvedReceipt = null;
    }

    if (resolvedPaymentMethodId && !resolvedReceipt) {
      throw new BadRequest("receipt file is required when payment_method_id is provided");
    }

    // 4. Recalculate items & stock inside a transaction so stock is never double-deducted or corrupted
    await db.transaction(async (tx) => {
      const txDb = tx as unknown as MySql2Database<typeof tenantSchema>;

      let totalPrice = round2(Number(existingOrder.price) || 0);
      let totalDiscount = round2(Number(existingOrder.discount) || 0);
      let totalTax = round2(Number(existingOrder.tax) || 0);
      let itemsFinalPrice = 0;

      if (items !== undefined) {
        const existingItems = await txDb
          .select({
            id: orderItems.id,
            product_id: orderItems.product_id,
            bundle_id: orderItems.bundle_id,
            value_ids: orderItems.value_ids,
            quantity: orderItems.quantity,
          })
          .from(orderItems)
          .where(eq(orderItems.order_id, existingOrder.id));

        // Restore previously deducted stock before validating & pricing the new items
        await restoreStockForOrderItems(txDb, existingItems);

        const preparedItems: Array<{
          product_id: string | null;
          bundle_id: string | null;
          value_ids: string[];
          quantity: number;
          price: string;
          discount: string;
          tax: string;
          final_price: string;
        }> = [];
        const stockDeductions: StockDeduction[] = [];

        for (const item of items) {
          if (item.bundle_id) {
            const bundlePricing = await validateAndPriceBundleOrder(
              txDb,
              item.bundle_id,
              item.quantity,
              lang
            );
            preparedItems.push({
              product_id: null,
              bundle_id: item.bundle_id,
              value_ids: [],
              quantity: item.quantity,
              price: bundlePricing.price,
              discount: bundlePricing.discount,
              tax: bundlePricing.tax,
              final_price: bundlePricing.final_price,
            });
            stockDeductions.push(...bundlePricing.deductions);
            continue;
          }

          if (!item.product_id) {
            throw new BadRequest("Provide either product_id or bundle_id for each item");
          }

          const totals = await computeOrderProductTotals(
            txDb,
            item.product_id,
            item.value_ids ?? [],
            item.quantity,
            lang
          );

          const [productRow] = await txDb
            .select({ id: products.id, related_stock: products.related_stock })
            .from(products)
            .where(eq(products.id, item.product_id))
            .limit(1);

          if (!productRow) {
            throw new NotFound("Product not found");
          }

          if (productRow.related_stock) {
            let variantId: string | null = null;
            if (totals.normalizedValueIds.length > 0) {
              const variant = await findMatchingVariant(
                txDb,
                item.product_id,
                totals.normalizedValueIds
              );
              if (!variant) throw new NotFound("Product variant not found");
              variantId = variant.id;
            }
            stockDeductions.push({
              productId: productRow.id,
              variantId,
              quantity: item.quantity,
            });
          }

          preparedItems.push({
            product_id: item.product_id,
            bundle_id: null,
            value_ids: totals.normalizedValueIds,
            quantity: item.quantity,
            price: totals.price,
            discount: totals.discount,
            tax: totals.tax,
            final_price: totals.final_price,
          });
        }

        // Verify aggregated stock across all lines (handles duplicate lines & bundle+standalone overlap)
        await assertAggregatedStock(txDb, stockDeductions, lang);

        await txDb.delete(orderItems).where(eq(orderItems.order_id, existingOrder.id));

        let sumPrice = 0;
        let sumDiscount = 0;
        let sumTax = 0;
        let sumFinal = 0;

        for (const prepared of preparedItems) {
          await txDb.insert(orderItems).values({
            order_id: existingOrder.id,
            product_id: prepared.product_id,
            bundle_id: prepared.bundle_id,
            value_ids: prepared.value_ids,
            quantity: prepared.quantity,
            price: prepared.price,
            discount: prepared.discount,
            tax: prepared.tax,
            final_price: prepared.final_price,
          });

          sumPrice += Number(prepared.price) || 0;
          sumDiscount += Number(prepared.discount) || 0;
          sumTax += Number(prepared.tax) || 0;
          sumFinal += Number(prepared.final_price) || 0;
        }

        await applyStockDeductions(txDb, stockDeductions);

        totalPrice = round2(sumPrice);
        totalDiscount = round2(sumDiscount);
        totalTax = round2(sumTax);
        itemsFinalPrice = round2(sumFinal);
      } else {
        const currentItems = await txDb
          .select({ final_price: orderItems.final_price })
          .from(orderItems)
          .where(eq(orderItems.order_id, existingOrder.id));

        itemsFinalPrice = round2(
          currentItems.reduce((sum, i) => sum + (Number(i.final_price) || 0), 0)
        );
      }

      const totalFinalPrice = round2(itemsFinalPrice + resolvedShippingPrice);

      await txDb
        .update(orders)
        .set({
          address_id: resolvedAddressId,
          payment_method: resolvedPaymentMethod,
          payment_method_id: resolvedPaymentMethodId,
          receipt: resolvedReceipt,
          shiping: resolvedShipping,
          shiping_price: resolvedShippingPrice.toFixed(2),
          price: totalPrice.toFixed(2),
          discount: totalDiscount.toFixed(2),
          tax: totalTax.toFixed(2),
          final_price: totalFinalPrice.toFixed(2),
        })
        .where(eq(orders.id, existingOrder.id));
    });

    const [updatedOrderRow] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, existingOrder.id))
      .limit(1);

    const [customerRow] = await db
      .select({ name: customers.name })
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1);

    if (updatedOrderRow) {
      await notifyOrderUpdated({
        db,
        subdomain: req.subdomain,
        order: updatedOrderRow,
        customerName: customerRow?.name || existingOrder.customer_name || "Customer",
      });
    }

    const updatedOrder = await fetchCustomerOrderDetails(
      req,
      db,
      customerId,
      existingOrder.id,
      lang
    );

    return SuccessResponse(
      res,
      {
        message: "Order updated successfully",
        order: updatedOrder,
      },
      200
    );
  } catch (error) {
    await cleanupUploadedFile(req);
    throw error;
  }
}
