import { eq, inArray } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import {
  addresses,
  bundles,
  cities,
  customers,
  orders,
  products,
  refundProducts,
  refunds,
  values,
  zones,
} from "../models/schema";
import { getGoogleMapsUrl, getLocalizedText } from "../utils/localization";

export type TenantDatabase = MySql2Database<typeof tenantSchema>;

export const refundSummarySelect = {
  id: refunds.id,
  order_id: refunds.order_id,
  order_number: orders.order_number,
  customer_id: refunds.customer_id,
  is_guest: refunds.is_guest,
  final_price: refunds.final_price,
  reject_reason: refunds.reject_reason,
  reasons: refunds.reasons,
  status: refunds.status,
  createdAt: refunds.createdAt,
  updatedAt: refunds.updatedAt,
  order_customer_name: orders.customer_name,
  order_customer_phone: orders.customer_phone,
  customer_name: customers.name,
  customer_phone: customers.phone,
};

export type RefundSummaryRow = {
  id: string;
  order_id: string;
  order_number: string;
  customer_id: string | null;
  is_guest: boolean;
  final_price: string;
  reject_reason: string | null;
  reasons: string | null;
  status: "pending" | "approve" | "reject";
  createdAt: Date;
  updatedAt: Date;
  order_customer_name: string | null;
  order_customer_phone: string | null;
  customer_name: string | null;
  customer_phone: string | null;
};

export const refundBaseSelect = {
  ...refundSummarySelect,
  address_id: addresses.id,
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
};

export type RefundRow = {
  id: string;
  order_id: string;
  order_number: string;
  customer_id: string | null;
  is_guest: boolean;
  final_price: string;
  reject_reason: string | null;
  reasons: string | null;
  status: "pending" | "approve" | "reject";
  createdAt: Date;
  updatedAt: Date;
  order_customer_name: string | null;
  order_customer_phone: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  address_id: string | null;
  city_id: string | null;
  city_name: unknown;
  zone_id: string | null;
  zone_name: unknown;
  building_num: string | null;
  floor: string | null;
  address_text: string | null;
  street: string | null;
  lat: string | null;
  lng: string | null;
  additional_data: string | null;
};

export type FormattedRefundProduct = {
  product: {
    id: string;
    name: string;
  } | null;
  bundle: {
    id: string;
    name: string;
  } | null;
  quantity: number;
  values: {
    id: string;
    name: string;
  }[];
};

/**
 * Fetches refund products/bundles and their localized value names for a batch of refund IDs.
 */
export async function fetchRefundProductsMap(
  db: TenantDatabase,
  refundIds: string[],
  lang?: string
): Promise<Map<string, FormattedRefundProduct[]>> {
  const result = new Map<string, FormattedRefundProduct[]>();
  if (refundIds.length === 0) return result;

  const items = await db
    .select({
      refund_id: refundProducts.refund_id,
      product_id: refundProducts.product_id,
      product_name: products.name,
      bundle_id: refundProducts.bundle_id,
      bundle_name: bundles.name,
      values_ids: refundProducts.values_ids,
      quantity: refundProducts.quantity,
    })
    .from(refundProducts)
    .leftJoin(products, eq(refundProducts.product_id, products.id))
    .leftJoin(bundles, eq(refundProducts.bundle_id, bundles.id))
    .where(inArray(refundProducts.refund_id, refundIds));

  const allValueIds = Array.from(
    new Set(items.flatMap((item) => (Array.isArray(item.values_ids) ? item.values_ids : [])))
  );

  const valueRows =
    allValueIds.length > 0
      ? await db
          .select({
            id: values.id,
            name: values.name,
          })
          .from(values)
          .where(inArray(values.id, allValueIds))
      : [];

  const valueMap = new Map(valueRows.map((v) => [v.id, v.name]));

  for (const item of items) {
    const valIds = Array.isArray(item.values_ids) ? item.values_ids : [];
    const formattedItem: FormattedRefundProduct = {
      product: item.product_id
        ? {
            id: item.product_id,
            name: getLocalizedText(item.product_name, lang),
          }
        : null,
      bundle: item.bundle_id
        ? {
            id: item.bundle_id,
            name: getLocalizedText(item.bundle_name, lang),
          }
        : null,
      quantity: item.quantity,
      values: valIds.map((valId) => ({
        id: valId,
        name: getLocalizedText(valueMap.get(valId), lang),
      })),
    };

    const existing = result.get(item.refund_id);
    if (existing) {
      existing.push(formattedItem);
    } else {
      result.set(item.refund_id, [formattedItem]);
    }
  }

  return result;
}

/**
 * Formats a compact refund summary row for paginated list endpoints.
 */
export function formatRefundSummary(row: RefundSummaryRow) {
  return {
    id: row.id,
    order_id: row.order_id,
    order_number: row.order_number,
    customer_id: row.customer_id ?? null,
    customer_name: row.is_guest ? row.order_customer_name ?? null : row.customer_name ?? null,
    customer_phone: row.is_guest ? row.order_customer_phone ?? null : row.customer_phone ?? null,
    final_price: Number(row.final_price),
    reject_reason: row.reject_reason ?? null,
    reasons: row.reasons ?? null,
    status: row.status,
    is_guest: row.is_guest,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Formats a joined refund row with localized address and refund products/bundles.
 */
export function formatRefundRecord(
  row: RefundRow,
  productsList: FormattedRefundProduct[],
  lang?: string
) {
  return {
    id: row.id,
    order_id: row.order_id,
    order_number: row.order_number,
    customer_id: row.customer_id ?? null,
    customer_name: row.is_guest ? row.order_customer_name ?? null : row.customer_name ?? null,
    customer_phone: row.is_guest ? row.order_customer_phone ?? null : row.customer_phone ?? null,
    final_price: Number(row.final_price),
    reject_reason: row.reject_reason ?? null,
    reasons: row.reasons ?? null,
    status: row.status,
    is_guest: row.is_guest,
    address: row.address_id
      ? {
          id: row.address_id,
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
        }
      : null,
    products: productsList,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
