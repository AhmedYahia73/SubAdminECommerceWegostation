"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.refundBaseSelect = exports.refundSummarySelect = void 0;
exports.fetchRefundProductsMap = fetchRefundProductsMap;
exports.formatRefundSummary = formatRefundSummary;
exports.formatRefundRecord = formatRefundRecord;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const localization_1 = require("../utils/localization");
exports.refundSummarySelect = {
    id: schema_1.refunds.id,
    order_id: schema_1.refunds.order_id,
    order_number: schema_1.orders.order_number,
    customer_id: schema_1.refunds.customer_id,
    is_guest: schema_1.refunds.is_guest,
    final_price: schema_1.refunds.final_price,
    reject_reason: schema_1.refunds.reject_reason,
    reasons: schema_1.refunds.reasons,
    status: schema_1.refunds.status,
    createdAt: schema_1.refunds.createdAt,
    updatedAt: schema_1.refunds.updatedAt,
    order_customer_name: schema_1.orders.customer_name,
    order_customer_phone: schema_1.orders.customer_phone,
    customer_name: schema_1.customers.name,
    customer_phone: schema_1.customers.phone,
};
exports.refundBaseSelect = {
    ...exports.refundSummarySelect,
    address_id: schema_1.addresses.id,
    city_id: schema_1.cities.id,
    city_name: schema_1.cities.name,
    zone_id: schema_1.zones.id,
    zone_name: schema_1.zones.name,
    building_num: schema_1.addresses.building_num,
    floor: schema_1.addresses.floor,
    address_text: schema_1.addresses.address,
    street: schema_1.addresses.street,
    lat: schema_1.addresses.lat,
    lng: schema_1.addresses.lng,
    additional_data: schema_1.addresses.additional_data,
};
/**
 * Fetches refund products/bundles and their localized value names for a batch of refund IDs.
 */
async function fetchRefundProductsMap(db, refundIds, lang) {
    const result = new Map();
    if (refundIds.length === 0)
        return result;
    const items = await db
        .select({
        refund_id: schema_1.refundProducts.refund_id,
        product_id: schema_1.refundProducts.product_id,
        product_name: schema_1.products.name,
        bundle_id: schema_1.refundProducts.bundle_id,
        bundle_name: schema_1.bundles.name,
        values_ids: schema_1.refundProducts.values_ids,
        quantity: schema_1.refundProducts.quantity,
    })
        .from(schema_1.refundProducts)
        .leftJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.refundProducts.product_id, schema_1.products.id))
        .leftJoin(schema_1.bundles, (0, drizzle_orm_1.eq)(schema_1.refundProducts.bundle_id, schema_1.bundles.id))
        .where((0, drizzle_orm_1.inArray)(schema_1.refundProducts.refund_id, refundIds));
    const allValueIds = Array.from(new Set(items.flatMap((item) => (Array.isArray(item.values_ids) ? item.values_ids : []))));
    const valueRows = allValueIds.length > 0
        ? await db
            .select({
            id: schema_1.values.id,
            name: schema_1.values.name,
        })
            .from(schema_1.values)
            .where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValueIds))
        : [];
    const valueMap = new Map(valueRows.map((v) => [v.id, v.name]));
    for (const item of items) {
        const valIds = Array.isArray(item.values_ids) ? item.values_ids : [];
        const formattedItem = {
            product: item.product_id
                ? {
                    id: item.product_id,
                    name: (0, localization_1.getLocalizedText)(item.product_name, lang),
                }
                : null,
            bundle: item.bundle_id
                ? {
                    id: item.bundle_id,
                    name: (0, localization_1.getLocalizedText)(item.bundle_name, lang),
                }
                : null,
            quantity: item.quantity,
            values: valIds.map((valId) => ({
                id: valId,
                name: (0, localization_1.getLocalizedText)(valueMap.get(valId), lang),
            })),
        };
        const existing = result.get(item.refund_id);
        if (existing) {
            existing.push(formattedItem);
        }
        else {
            result.set(item.refund_id, [formattedItem]);
        }
    }
    return result;
}
/**
 * Formats a compact refund summary row for paginated list endpoints.
 */
function formatRefundSummary(row) {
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
function formatRefundRecord(row, productsList, lang) {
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
                    ? { id: row.city_id, name: (0, localization_1.getLocalizedText)(row.city_name, lang) }
                    : null,
                zone: row.zone_id
                    ? { id: row.zone_id, name: (0, localization_1.getLocalizedText)(row.zone_name, lang) }
                    : null,
                building_num: row.building_num,
                floor: row.floor,
                address: row.address_text,
                street: row.street,
                lat: row.lat,
                lng: row.lng,
                additional_data: row.additional_data,
                map_url: (0, localization_1.getGoogleMapsUrl)(row.lat, row.lng),
            }
            : null,
        products: productsList,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
