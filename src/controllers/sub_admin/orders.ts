import { Request, Response } from "express";
import { and, desc, eq, inArray, sql, SQL } from "drizzle-orm";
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
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getGoogleMapsUrl, getLocalizedText } from "../../utils/localization";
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

// 1. Fetch All Orders (Paginated, localized via required ?lang=)
export async function getAllOrders(req: Request, res: Response) {
  const db = req.db;
  const lang = String(req.query.lang).trim();
  const statusFilter = req.query.status as
    | "pending"
    | "approve"
    | "reject"
    | "faild"
    | "canceled"
    | "returned"
    | undefined;
  const { page, limit, offset } = getPaginationParams(req);

  const conditions: SQL[] = [];
  if (statusFilter) {
    conditions.push(eq(orders.status, statusFilter));
  }
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(orders)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select({
      id: orders.id,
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
      customer_name: customers.name,
      customer_phone: customers.phone,
      status: orders.status,
      shiping: orders.shiping,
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
    customer_name: row.is_guest ? row.order_customer_name : row.customer_name ?? null,
    customer_phone: row.is_guest ? row.order_customer_phone : row.customer_phone ?? null,
    status: row.status,
    is_guest: row.is_guest,
    shiping: row.shiping,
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

// 2. Get Order By ID with exact fields, address + map link, and products + attributes/values
export async function getOrderById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = String(req.query.lang).trim();

  const [row] = await db
    .select({
      id: orders.id,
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
      customer_name: customers.name,
      customer_phone: customers.phone,
      status: orders.status,
      shiping: orders.shiping,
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
    .where(eq(orders.id, id))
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
        is_guest: row.is_guest,
        shiping: row.shiping,
        products: formattedProducts,
      },
    },
    200
  );
}

// 3. Update Order Status
export async function updateOrderStatus(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { status } = req.body as {
    status: "pending" | "approve" | "reject" | "faild" | "canceled" | "returned";
  };

  const [existing] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);

  if (!existing) throw new NotFound("Order not found");

  await db.update(orders).set({ status }).where(eq(orders.id, id));

  return SuccessResponse(res, { message: "Order status updated successfully", status }, 200);
}
