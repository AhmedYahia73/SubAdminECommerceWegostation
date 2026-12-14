"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomerOrders = getCustomerOrders;
exports.trackOrder = trackOrder;
exports.getCustomerOrderById = getCustomerOrderById;
exports.rateCustomerOrder = rateCustomerOrder;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pagination_1 = require("../../utils/pagination");
const pricing_1 = require("../../utils/pricing");
function resolveReceiptLink(req, receipt) {
    if (!receipt)
        return null;
    if (receipt.startsWith("http://") || receipt.startsWith("https://")) {
        return receipt;
    }
    const clean = receipt.startsWith("/") ? receipt.slice(1) : receipt;
    return `${req.protocol}://${req.get("host")}/${clean}`;
}
function parseDateBound(raw, bound) {
    const trimmed = raw.trim();
    const parsed = new Date(trimmed);
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        if (bound === "start") {
            parsed.setUTCHours(0, 0, 0, 0);
        }
        else {
            parsed.setUTCHours(23, 59, 59, 999);
        }
    }
    return parsed;
}
/**
 * Fetch paginated order history for the authenticated customer (excludes "faild" orders).
 */
async function getCustomerOrders(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const lang = (0, localization_1.extractLang)(req);
    const statusFilter = req.query.status;
    const dateFrom = typeof req.query.date_from === "string" ? req.query.date_from.trim() : "";
    const dateTo = typeof req.query.date_to === "string" ? req.query.date_to.trim() : "";
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const paymentMethod = typeof req.query.payment_method === "string" ? req.query.payment_method.trim() : "";
    const paymentMethodId = typeof req.query.payment_method_id === "string" ? req.query.payment_method_id.trim() : "";
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    // Scope strictly to the logged-in customer and exclude "faild" orders
    const conditions = [(0, drizzle_orm_1.eq)(schema_1.orders.customer_id, customerId), (0, drizzle_orm_1.ne)(schema_1.orders.status, "faild")];
    if (statusFilter) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.status, statusFilter));
    }
    if (dateFrom) {
        conditions.push((0, drizzle_orm_1.gte)(schema_1.orders.createdAt, parseDateBound(dateFrom, "start")));
    }
    if (dateTo) {
        conditions.push((0, drizzle_orm_1.lte)(schema_1.orders.createdAt, parseDateBound(dateTo, "end")));
    }
    if (paymentMethod) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.payment_method, paymentMethod));
    }
    if (paymentMethodId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.orders.payment_method_id, paymentMethodId));
    }
    if (search) {
        const pattern = `%${search}%`;
        conditions.push((0, drizzle_orm_1.sql) `CAST(${schema_1.orders.order_number} AS CHAR) LIKE ${pattern}`);
    }
    const whereClause = (0, drizzle_orm_1.and)(...conditions);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.orders)
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select({
        id: schema_1.orders.id,
        order_number: schema_1.orders.order_number,
        price: schema_1.orders.price,
        discount: schema_1.orders.discount,
        tax: schema_1.orders.tax,
        final_price: schema_1.orders.final_price,
        shiping_price: schema_1.orders.shiping_price,
        payment_method_id: schema_1.orders.payment_method_id,
        payment_method_name: schema_1.paymentMethods.name,
        payment_method: schema_1.orders.payment_method,
        transaction_id: schema_1.orders.transaction_id,
        receipt: schema_1.orders.receipt,
        is_guest: schema_1.orders.is_guest,
        order_customer_name: schema_1.orders.customer_name,
        order_customer_phone: schema_1.orders.customer_phone,
        customer_id: schema_1.orders.customer_id,
        customer_name: schema_1.customers.name,
        customer_phone: schema_1.customers.phone,
        status: schema_1.orders.status,
        reject_reason: schema_1.orders.reject_reason,
        shiping: schema_1.orders.shiping,
        shiping_status: schema_1.orders.shiping_status,
        shipping_tracking_number: schema_1.orders.shipping_tracking_number,
        rate: schema_1.orders.rate,
        comment: schema_1.orders.comment,
        createdAt: schema_1.orders.createdAt,
        updatedAt: schema_1.orders.updatedAt,
    })
        .from(schema_1.orders)
        .leftJoin(schema_1.paymentMethods, (0, drizzle_orm_1.eq)(schema_1.orders.payment_method_id, schema_1.paymentMethods.id))
        .leftJoin(schema_1.customers, (0, drizzle_orm_1.eq)(schema_1.orders.customer_id, schema_1.customers.id))
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.orders.createdAt))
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
                name: (0, localization_1.getLocalizedText)(row.payment_method_name, lang),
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
    return (0, response_1.SuccessResponse)(res, {
        orders: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
/**
 * Shared helper to fetch and localize order items with their attributes/values.
 */
async function fetchFormattedOrderProducts(db, orderId, lang) {
    const items = await db
        .select({
        product_id: schema_1.orderItems.product_id,
        product_name: schema_1.products.name,
        price: schema_1.orderItems.price,
        discount: schema_1.orderItems.discount,
        tax: schema_1.orderItems.tax,
        final_price: schema_1.orderItems.final_price,
        quantity: schema_1.orderItems.quantity,
        value_ids: schema_1.orderItems.value_ids,
    })
        .from(schema_1.orderItems)
        .innerJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.orderItems.product_id, schema_1.products.id))
        .where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, orderId));
    const allValueIds = Array.from(new Set(items.flatMap((item) => (0, pricing_1.parseValueIds)(item.value_ids))));
    const valueAttrRows = allValueIds.length > 0
        ? await db
            .select({
            value_id: schema_1.values.id,
            value_name: schema_1.values.name,
            attribute_id: schema_1.attributes.id,
            attribute_name: schema_1.attributes.name,
        })
            .from(schema_1.values)
            .innerJoin(schema_1.attributes, (0, drizzle_orm_1.eq)(schema_1.values.attribute_id, schema_1.attributes.id))
            .where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValueIds))
        : [];
    const valueAttrMap = new Map(valueAttrRows.map((v) => [v.value_id, v]));
    return items.map((item) => {
        const valIds = (0, pricing_1.parseValueIds)(item.value_ids);
        return {
            id: item.product_id,
            name: (0, localization_1.getLocalizedText)(item.product_name, lang),
            price: Number(item.price),
            discount: Number(item.discount),
            tax: Number(item.tax),
            final_price: Number(item.final_price),
            quantity: item.quantity,
            attributes: valIds.map((valId) => {
                const joined = valueAttrMap.get(valId);
                return {
                    id: joined?.attribute_id || "",
                    name: (0, localization_1.getLocalizedText)(joined?.attribute_name, lang),
                    value: {
                        id: valId,
                        name: (0, localization_1.getLocalizedText)(joined?.value_name, lang),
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
async function trackOrder(req, res) {
    const db = req.db;
    const orderNumber = String(req.params.order_number || "").trim();
    const lang = (0, localization_1.extractLang)(req);
    const authenticatedCustomerId = req.user?.id;
    if (!orderNumber) {
        throw new Errors_1.BadRequest("order_number is required");
    }
    const searchCondition = authenticatedCustomerId
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.orders.order_number, orderNumber), (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.customer_id, authenticatedCustomerId), (0, drizzle_orm_1.like)(schema_1.orders.order_number, `%${orderNumber}%`)))
        : (0, drizzle_orm_1.eq)(schema_1.orders.order_number, orderNumber);
    const [row] = await db
        .select({
        id: schema_1.orders.id,
        order_number: schema_1.orders.order_number,
        price: schema_1.orders.price,
        discount: schema_1.orders.discount,
        tax: schema_1.orders.tax,
        final_price: schema_1.orders.final_price,
        shiping_price: schema_1.orders.shiping_price,
        payment_method_id: schema_1.orders.payment_method_id,
        payment_method_name: schema_1.paymentMethods.name,
        payment_method: schema_1.orders.payment_method,
        customer_id: schema_1.orders.customer_id,
        status: schema_1.orders.status,
        reject_reason: schema_1.orders.reject_reason,
        shiping: schema_1.orders.shiping,
        shiping_status: schema_1.orders.shiping_status,
        shipping_tracking_number: schema_1.orders.shipping_tracking_number,
        createdAt: schema_1.orders.createdAt,
        updatedAt: schema_1.orders.updatedAt,
    })
        .from(schema_1.orders)
        .leftJoin(schema_1.paymentMethods, (0, drizzle_orm_1.eq)(schema_1.orders.payment_method_id, schema_1.paymentMethods.id))
        .where((0, drizzle_orm_1.and)(searchCondition, (0, drizzle_orm_1.ne)(schema_1.orders.status, "faild")))
        .orderBy((0, drizzle_orm_1.desc)(schema_1.orders.createdAt))
        .limit(1);
    if (!row) {
        throw new Errors_1.NotFound("Order not found");
    }
    const formattedProducts = await fetchFormattedOrderProducts(db, row.id, lang);
    return (0, response_1.SuccessResponse)(res, {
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
                    name: (0, localization_1.getLocalizedText)(row.payment_method_name, lang),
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
    }, 200);
}
/**
 * Fetch a single order by order_number (or UUID ID) for the authenticated customer with address + map link and products/attributes.
 */
async function getCustomerOrderById(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const identifier = String(req.params.id || "").trim();
    const lang = (0, localization_1.extractLang)(req);
    const [row] = await db
        .select({
        id: schema_1.orders.id,
        order_number: schema_1.orders.order_number,
        price: schema_1.orders.price,
        discount: schema_1.orders.discount,
        tax: schema_1.orders.tax,
        final_price: schema_1.orders.final_price,
        shiping_price: schema_1.orders.shiping_price,
        payment_method_id: schema_1.orders.payment_method_id,
        payment_method_name: schema_1.paymentMethods.name,
        payment_method: schema_1.orders.payment_method,
        transaction_id: schema_1.orders.transaction_id,
        receipt: schema_1.orders.receipt,
        is_guest: schema_1.orders.is_guest,
        order_customer_name: schema_1.orders.customer_name,
        order_customer_phone: schema_1.orders.customer_phone,
        customer_id: schema_1.orders.customer_id,
        customer_name: schema_1.customers.name,
        customer_phone: schema_1.customers.phone,
        status: schema_1.orders.status,
        reject_reason: schema_1.orders.reject_reason,
        shiping: schema_1.orders.shiping,
        shiping_status: schema_1.orders.shiping_status,
        shipping_tracking_number: schema_1.orders.shipping_tracking_number,
        rate: schema_1.orders.rate,
        comment: schema_1.orders.comment,
        createdAt: schema_1.orders.createdAt,
        updatedAt: schema_1.orders.updatedAt,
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
    })
        .from(schema_1.orders)
        .leftJoin(schema_1.paymentMethods, (0, drizzle_orm_1.eq)(schema_1.orders.payment_method_id, schema_1.paymentMethods.id))
        .leftJoin(schema_1.customers, (0, drizzle_orm_1.eq)(schema_1.orders.customer_id, schema_1.customers.id))
        .leftJoin(schema_1.addresses, (0, drizzle_orm_1.eq)(schema_1.orders.address_id, schema_1.addresses.id))
        .leftJoin(schema_1.cities, (0, drizzle_orm_1.eq)(schema_1.addresses.city_id, schema_1.cities.id))
        .leftJoin(schema_1.zones, (0, drizzle_orm_1.eq)(schema_1.addresses.zone_id, schema_1.zones.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.orders.order_number, identifier), (0, drizzle_orm_1.eq)(schema_1.orders.id, identifier)), (0, drizzle_orm_1.eq)(schema_1.orders.customer_id, customerId), (0, drizzle_orm_1.ne)(schema_1.orders.status, "faild")))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Order not found");
    const formattedProducts = await fetchFormattedOrderProducts(db, row.id, lang);
    return (0, response_1.SuccessResponse)(res, {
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
                    name: (0, localization_1.getLocalizedText)(row.payment_method_name, lang),
                }
                : null,
            receipt: resolveReceiptLink(req, row.receipt),
            customer_id: row.customer_id ?? null,
            customer_name: row.is_guest ? row.order_customer_name : row.customer_name ?? null,
            customer_phone: row.is_guest ? row.order_customer_phone : row.customer_phone ?? null,
            address: {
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
    }, 200);
}
/**
 * Rate and optionally comment on a delivered order belonging to the authenticated customer.
 */
async function rateCustomerOrder(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const { order_id, rate, comment } = req.body;
    const [order] = await db
        .select({
        id: schema_1.orders.id,
        status: schema_1.orders.status,
        comment: schema_1.orders.comment,
    })
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.id, order_id), (0, drizzle_orm_1.eq)(schema_1.orders.customer_id, customerId), (0, drizzle_orm_1.ne)(schema_1.orders.status, "faild")))
        .limit(1);
    if (!order) {
        throw new Errors_1.NotFound("Order not found");
    }
    if (order.status !== "delivered") {
        throw new Errors_1.BadRequest("Only delivered orders can be rated");
    }
    const nextComment = comment !== undefined ? comment : order.comment;
    await db
        .update(schema_1.orders)
        .set({
        rate: Number(rate).toFixed(2),
        comment: nextComment ?? null,
    })
        .where((0, drizzle_orm_1.eq)(schema_1.orders.id, order_id));
    return (0, response_1.SuccessResponse)(res, {
        message: "Order rated successfully",
        order: {
            id: order.id,
            rate: Number(rate),
            comment: nextComment ?? null,
        },
    }, 200);
}
