"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomerOrders = getCustomerOrders;
exports.trackOrder = trackOrder;
exports.getCustomerOrderById = getCustomerOrderById;
exports.rateCustomerOrder = rateCustomerOrder;
exports.updateCustomerOrder = updateCustomerOrder;
const promises_1 = __importDefault(require("fs/promises"));
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pagination_1 = require("../../utils/pagination");
const pricing_1 = require("../../utils/pricing");
const cartSyncService_1 = require("../../services/cartSyncService");
const bundleOrderService_1 = require("../../services/bundleOrderService");
const orderConfirmationService_1 = require("../../services/orderConfirmationService");
const paymentGatewayService_1 = require("../../services/paymentGatewayService");
const handleImages_1 = require("../../utils/handleImages");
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
    // Scope strictly to the logged-in customer, online orders only, and exclude "faild" orders
    const conditions = [
        (0, drizzle_orm_1.eq)(schema_1.orders.customer_id, customerId),
        (0, drizzle_orm_1.eq)(schema_1.orders.type, "online"),
        (0, drizzle_orm_1.ne)(schema_1.orders.status, "faild"),
    ];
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
        .where((0, drizzle_orm_1.and)(searchCondition, (0, drizzle_orm_1.eq)(schema_1.orders.type, "online"), (0, drizzle_orm_1.ne)(schema_1.orders.status, "faild")))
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
function hasShippingValue(shiping) {
    if (shiping === undefined || shiping === null || shiping === false || shiping === 0) {
        return false;
    }
    const normalized = String(shiping).trim().toLowerCase();
    return normalized !== "" && normalized !== "false" && normalized !== "0";
}
async function cleanupUploadedFile(req) {
    if (req.file?.path) {
        await promises_1.default.unlink(req.file.path).catch(() => undefined);
    }
}
async function fetchCustomerOrderDetails(req, db, customerId, identifier, lang) {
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
    };
}
/**
 * Fetch a single order by order_number (or UUID ID) for the authenticated customer with address + map link and products/attributes.
 */
async function getCustomerOrderById(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const identifier = String(req.params.id || "").trim();
    const lang = (0, localization_1.extractLang)(req);
    const order = await fetchCustomerOrderDetails(req, db, customerId, identifier, lang);
    return (0, response_1.SuccessResponse)(res, { order }, 200);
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
/**
 * Edit an order belonging to the authenticated customer while its status is still "pending".
 * Preserves stock accounting, live pricing/taxes/discounts/tiers, shipping & totals, and sends a real-time admin notification.
 */
async function updateCustomerOrder(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const identifier = String(req.params.id || "").trim();
    const lang = (0, localization_1.extractLang)(req);
    try {
        const { status, reject_reason, items, address_id, payment_method, payment_method_id, receipt, shiping, shiping_price, } = req.body;
        const hasOtherUpdates = items !== undefined ||
            address_id !== undefined ||
            payment_method !== undefined ||
            payment_method_id !== undefined ||
            receipt !== undefined ||
            shiping !== undefined ||
            shiping_price !== undefined ||
            Boolean(req.file);
        const hasAnyUpdate = status !== undefined || hasOtherUpdates;
        if (!hasAnyUpdate) {
            throw new Errors_1.BadRequest("At least one field must be provided to update the order");
        }
        const [existingOrder] = await db
            .select()
            .from(schema_1.orders)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.orders.order_number, identifier), (0, drizzle_orm_1.eq)(schema_1.orders.id, identifier)), (0, drizzle_orm_1.eq)(schema_1.orders.customer_id, customerId), (0, drizzle_orm_1.ne)(schema_1.orders.status, "faild")))
            .limit(1);
        if (!existingOrder) {
            throw new Errors_1.NotFound("Order not found");
        }
        if (existingOrder.status !== "pending") {
            throw new Errors_1.BadRequest("Only pending orders can be edited or canceled");
        }
        if (existingOrder.transaction_id || (0, paymentGatewayService_1.resolveGatewayName)(existingOrder.payment_method)) {
            throw new Errors_1.BadRequest("Orders paid via an online payment gateway cannot be edited");
        }
        // Handle customer cancellation of a pending order (restores stock + notifies admin)
        if (status === "canceled") {
            if (hasOtherUpdates) {
                throw new Errors_1.BadRequest("Cannot modify order fields while canceling the order");
            }
            const trimmedReason = typeof reject_reason === "string" ? reject_reason.trim() : "";
            const resolvedRejectReason = trimmedReason || null;
            await db.transaction(async (tx) => {
                const txDb = tx;
                const existingItems = await txDb
                    .select({
                    product_id: schema_1.orderItems.product_id,
                    bundle_id: schema_1.orderItems.bundle_id,
                    value_ids: schema_1.orderItems.value_ids,
                    quantity: schema_1.orderItems.quantity,
                })
                    .from(schema_1.orderItems)
                    .where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, existingOrder.id));
                await (0, bundleOrderService_1.restoreStockForOrderItems)(txDb, existingItems);
                await txDb
                    .update(schema_1.orders)
                    .set({
                    status: "canceled",
                    reject_reason: resolvedRejectReason,
                })
                    .where((0, drizzle_orm_1.eq)(schema_1.orders.id, existingOrder.id));
            });
            const [canceledOrderRow] = await db
                .select()
                .from(schema_1.orders)
                .where((0, drizzle_orm_1.eq)(schema_1.orders.id, existingOrder.id))
                .limit(1);
            const [customerRow] = await db
                .select({ name: schema_1.customers.name })
                .from(schema_1.customers)
                .where((0, drizzle_orm_1.eq)(schema_1.customers.id, customerId))
                .limit(1);
            if (canceledOrderRow) {
                await (0, orderConfirmationService_1.notifyOrderUpdated)({
                    db,
                    subdomain: req.subdomain,
                    order: canceledOrderRow,
                    customerName: customerRow?.name || existingOrder.customer_name || "Customer",
                    action: "canceled",
                });
            }
            const canceledOrder = await fetchCustomerOrderDetails(req, db, customerId, existingOrder.id, lang);
            return (0, response_1.SuccessResponse)(res, {
                message: "Order canceled successfully",
                order: canceledOrder,
            }, 200);
        }
        // 1. Resolve address_id if updated
        let resolvedAddressId = existingOrder.address_id;
        if (address_id !== undefined) {
            const [addr] = await db
                .select({ id: schema_1.addresses.id })
                .from(schema_1.addresses)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.addresses.id, address_id), (0, drizzle_orm_1.eq)(schema_1.addresses.customer_id, customerId)))
                .limit(1);
            if (!addr) {
                throw new Errors_1.NotFound("Address not found");
            }
            resolvedAddressId = addr.id;
        }
        // 2. Resolve shipping & shiping_price
        let resolvedShipping = existingOrder.shiping;
        let resolvedShippingPrice = (0, pricing_1.round2)(Number(existingOrder.shiping_price) || 0);
        if (shiping !== undefined) {
            if (hasShippingValue(shiping)) {
                resolvedShipping = typeof shiping === "boolean" ? "true" : String(shiping).trim();
                if (shiping_price !== undefined && shiping_price !== null) {
                    resolvedShippingPrice = (0, pricing_1.round2)(Number(shiping_price));
                }
                else if (shiping_price === null || !hasShippingValue(existingOrder.shiping)) {
                    throw new Errors_1.BadRequest("shiping_price is required when shiping has a value");
                }
            }
            else {
                resolvedShipping = null;
                resolvedShippingPrice = 0;
            }
        }
        else if (shiping_price !== undefined) {
            if (!hasShippingValue(existingOrder.shiping)) {
                throw new Errors_1.BadRequest("shiping must be enabled to set shiping_price");
            }
            if (shiping_price === null) {
                throw new Errors_1.BadRequest("shiping_price cannot be null while shiping is enabled");
            }
            resolvedShippingPrice = (0, pricing_1.round2)(Number(shiping_price));
        }
        // 3. Resolve payment_method, payment_method_id & receipt
        let resolvedPaymentMethod = existingOrder.payment_method;
        if (payment_method !== undefined) {
            const trimmedPm = payment_method.trim();
            if ((0, paymentGatewayService_1.resolveGatewayName)(trimmedPm)) {
                throw new Errors_1.BadRequest("Cannot switch to an online payment gateway while editing an order");
            }
            resolvedPaymentMethod = trimmedPm;
        }
        let resolvedPaymentMethodId = existingOrder.payment_method_id;
        if (payment_method_id !== undefined) {
            resolvedPaymentMethodId = payment_method_id ? payment_method_id.trim() : null;
        }
        if (resolvedPaymentMethodId) {
            const [pm] = await db
                .select({ id: schema_1.paymentMethods.id })
                .from(schema_1.paymentMethods)
                .where((0, drizzle_orm_1.eq)(schema_1.paymentMethods.id, resolvedPaymentMethodId))
                .limit(1);
            if (!pm) {
                throw new Errors_1.NotFound("Payment method not found");
            }
        }
        let resolvedReceipt = existingOrder.receipt;
        if (req.file) {
            resolvedReceipt = await (0, handleImages_1.updateImage)(req, req.file, "uploads", existingOrder.receipt);
        }
        else if (receipt !== undefined) {
            if (receipt && receipt.trim()) {
                resolvedReceipt = await (0, handleImages_1.updateImage)(req, receipt.trim(), "uploads", existingOrder.receipt);
            }
            else {
                if (existingOrder.receipt) {
                    await (0, handleImages_1.deleteImage)(existingOrder.receipt);
                }
                resolvedReceipt = null;
            }
        }
        else if (payment_method_id === null && existingOrder.receipt) {
            await (0, handleImages_1.deleteImage)(existingOrder.receipt);
            resolvedReceipt = null;
        }
        if (resolvedPaymentMethodId && !resolvedReceipt) {
            throw new Errors_1.BadRequest("receipt file is required when payment_method_id is provided");
        }
        // 4. Recalculate items & stock inside a transaction so stock is never double-deducted or corrupted
        await db.transaction(async (tx) => {
            const txDb = tx;
            let totalPrice = (0, pricing_1.round2)(Number(existingOrder.price) || 0);
            let totalDiscount = (0, pricing_1.round2)(Number(existingOrder.discount) || 0);
            let totalTax = (0, pricing_1.round2)(Number(existingOrder.tax) || 0);
            let itemsFinalPrice = 0;
            if (items !== undefined) {
                const existingItems = await txDb
                    .select({
                    id: schema_1.orderItems.id,
                    product_id: schema_1.orderItems.product_id,
                    bundle_id: schema_1.orderItems.bundle_id,
                    value_ids: schema_1.orderItems.value_ids,
                    quantity: schema_1.orderItems.quantity,
                })
                    .from(schema_1.orderItems)
                    .where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, existingOrder.id));
                // Restore previously deducted stock before validating & pricing the new items
                await (0, bundleOrderService_1.restoreStockForOrderItems)(txDb, existingItems);
                const preparedItems = [];
                const stockDeductions = [];
                for (const item of items) {
                    if (item.bundle_id) {
                        const bundlePricing = await (0, bundleOrderService_1.validateAndPriceBundleOrder)(txDb, item.bundle_id, item.quantity, lang);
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
                        throw new Errors_1.BadRequest("Provide either product_id or bundle_id for each item");
                    }
                    const totals = await (0, cartSyncService_1.computeOrderProductTotals)(txDb, item.product_id, item.value_ids ?? [], item.quantity, lang);
                    const [productRow] = await txDb
                        .select({ id: schema_1.products.id, related_stock: schema_1.products.related_stock })
                        .from(schema_1.products)
                        .where((0, drizzle_orm_1.eq)(schema_1.products.id, item.product_id))
                        .limit(1);
                    if (!productRow) {
                        throw new Errors_1.NotFound("Product not found");
                    }
                    if (productRow.related_stock) {
                        let variantId = null;
                        if (totals.normalizedValueIds.length > 0) {
                            const variant = await (0, pricing_1.findMatchingVariant)(txDb, item.product_id, totals.normalizedValueIds);
                            if (!variant)
                                throw new Errors_1.NotFound("Product variant not found");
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
                await (0, bundleOrderService_1.assertAggregatedStock)(txDb, stockDeductions, lang);
                await txDb.delete(schema_1.orderItems).where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, existingOrder.id));
                let sumPrice = 0;
                let sumDiscount = 0;
                let sumTax = 0;
                let sumFinal = 0;
                for (const prepared of preparedItems) {
                    await txDb.insert(schema_1.orderItems).values({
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
                await (0, bundleOrderService_1.applyStockDeductions)(txDb, stockDeductions);
                totalPrice = (0, pricing_1.round2)(sumPrice);
                totalDiscount = (0, pricing_1.round2)(sumDiscount);
                totalTax = (0, pricing_1.round2)(sumTax);
                itemsFinalPrice = (0, pricing_1.round2)(sumFinal);
            }
            else {
                const currentItems = await txDb
                    .select({ final_price: schema_1.orderItems.final_price })
                    .from(schema_1.orderItems)
                    .where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, existingOrder.id));
                itemsFinalPrice = (0, pricing_1.round2)(currentItems.reduce((sum, i) => sum + (Number(i.final_price) || 0), 0));
            }
            const totalFinalPrice = (0, pricing_1.round2)(itemsFinalPrice + resolvedShippingPrice);
            await txDb
                .update(schema_1.orders)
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
                .where((0, drizzle_orm_1.eq)(schema_1.orders.id, existingOrder.id));
        });
        const [updatedOrderRow] = await db
            .select()
            .from(schema_1.orders)
            .where((0, drizzle_orm_1.eq)(schema_1.orders.id, existingOrder.id))
            .limit(1);
        const [customerRow] = await db
            .select({ name: schema_1.customers.name })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.id, customerId))
            .limit(1);
        if (updatedOrderRow) {
            await (0, orderConfirmationService_1.notifyOrderUpdated)({
                db,
                subdomain: req.subdomain,
                order: updatedOrderRow,
                customerName: customerRow?.name || existingOrder.customer_name || "Customer",
            });
        }
        const updatedOrder = await fetchCustomerOrderDetails(req, db, customerId, existingOrder.id, lang);
        return (0, response_1.SuccessResponse)(res, {
            message: "Order updated successfully",
            order: updatedOrder,
        }, 200);
    }
    catch (error) {
        await cleanupUploadedFile(req);
        throw error;
    }
}
