"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendOrderToMetaWebhook = sendOrderToMetaWebhook;
exports.notifyOrderConfirmed = notifyOrderConfirmed;
exports.notifyOrderUpdated = notifyOrderUpdated;
exports.finalizeConfirmedGatewayOrder = finalizeConfirmedGatewayOrder;
exports.incrementProductSellerCountForOrder = incrementProductSellerCountForOrder;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const boostaService_1 = require("./boostaService");
const orderLimitService_1 = require("./orderLimitService");
const socket_1 = require("../utils/socket");
const localization_1 = require("../utils/localization");
const pricing_1 = require("../utils/pricing");
/**
 * Sends newly placed active orders to the Meta WhatsApp webhook (StoreWebhookController::handleCustom).
 */
async function sendOrderToMetaWebhook(params) {
    const { db, order, customerName, customerPhone } = params;
    const phone = customerPhone?.trim() || order.customer_phone?.trim() || "";
    if (!phone)
        return;
    try {
        const [settingRow] = await db
            .select({
            api_key: schema_1.settings.api_key,
            currency: schema_1.settings.currency,
        })
            .from(schema_1.settings)
            .limit(1);
        const apiKey = settingRow?.api_key?.trim();
        if (!apiKey)
            return;
        const currency = settingRow?.currency?.trim() || "EGP";
        const metaBaseUrl = (process.env.META_BASE_URL || "https://bcknd.smartego.org").replace(/\/+$/, "");
        const itemsRows = await db
            .select({
            id: schema_1.orderItems.id,
            product_id: schema_1.orderItems.product_id,
            product_name: schema_1.products.name,
            quantity: schema_1.orderItems.quantity,
            final_price: schema_1.orderItems.final_price,
        })
            .from(schema_1.orderItems)
            .innerJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.orderItems.product_id, schema_1.products.id))
            .where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, order.id));
        const payload = {
            id: order.id,
            order_id: order.id,
            order_number: String(order.order_number ?? order.id),
            customer_name: customerName,
            customer_phone: phone,
            total_price: Number(order.final_price) || 0,
            currency,
            items: itemsRows.map((item) => ({
                id: item.id,
                product_id: item.product_id,
                name: (0, localization_1.getLocalizedText)(item.product_name, "ar"),
                quantity: item.quantity,
                price: item.quantity > 0 ? (0, pricing_1.round2)(Number(item.final_price) / item.quantity) : 0,
            })),
        };
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        await fetch(`${metaBaseUrl}/api/webhooks/custom/order`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-API-KEY": apiKey,
            },
            body: JSON.stringify(payload),
            signal: controller.signal,
        }).finally(() => clearTimeout(timeout));
    }
    catch (err) {
        console.error("Failed to send order to Meta webhook:", err);
    }
}
/**
 * Inserts an admin notification and emits real-time socket events for an active order.
 */
async function notifyOrderConfirmed(params) {
    const { db, subdomain, order, customerName, customerPhone } = params;
    const finalPrice = Number(order.final_price) || 0;
    const notificationId = (0, crypto_1.randomUUID)();
    const orderNumberLabel = order.order_number ?? order.id;
    const notificationBody = `Customer ${customerName} placed a new order (#${orderNumberLabel}) totaling ${finalPrice.toFixed(2)}.`;
    await db.insert(schema_1.notifications).values({
        id: notificationId,
        body: notificationBody,
        is_read: false,
    });
    const [createdNotification] = await db
        .select()
        .from(schema_1.notifications)
        .where((0, drizzle_orm_1.eq)(schema_1.notifications.id, notificationId))
        .limit(1);
    (0, socket_1.emitNewOrder)(subdomain, {
        id: order.id,
        order_number: order.order_number ?? null,
        price: Number(order.price) || 0,
        discount: Number(order.discount) || 0,
        tax: Number(order.tax) || 0,
        final_price: finalPrice,
        shiping_price: Number(order.shiping_price) || 0,
        payment_method: order.payment_method,
        payment_method_id: order.payment_method_id,
        transaction_id: order.transaction_id,
        receipt: order.receipt,
        customer_name: customerName,
        status: order.status,
        reject_reason: order.reject_reason ?? null,
        is_guest: order.is_guest,
        shiping: order.shiping,
        shiping_status: order.shiping_status ?? null,
        shipping_tracking_number: order.shipping_tracking_number ?? null,
        createdAt: order.createdAt || new Date(),
    });
    (0, socket_1.emitNewNotification)(subdomain, {
        id: notificationId,
        body: notificationBody,
        is_read: false,
        createdAt: createdNotification?.createdAt || new Date(),
    });
    await sendOrderToMetaWebhook({
        db,
        order,
        customerName,
        customerPhone,
    });
}
/**
 * Inserts an admin notification and emits real-time socket events when a customer updates or cancels a pending order.
 */
async function notifyOrderUpdated(params) {
    const { db, subdomain, order, customerName, action = "updated" } = params;
    const finalPrice = Number(order.final_price) || 0;
    const notificationId = (0, crypto_1.randomUUID)();
    const orderNumberLabel = order.order_number ?? order.id;
    const notificationBody = action === "canceled"
        ? `Customer ${customerName} canceled pending order (#${orderNumberLabel}) totaling ${finalPrice.toFixed(2)}.`
        : `Customer ${customerName} updated pending order (#${orderNumberLabel}) totaling ${finalPrice.toFixed(2)}.`;
    await db.insert(schema_1.notifications).values({
        id: notificationId,
        body: notificationBody,
        is_read: false,
    });
    const [createdNotification] = await db
        .select()
        .from(schema_1.notifications)
        .where((0, drizzle_orm_1.eq)(schema_1.notifications.id, notificationId))
        .limit(1);
    (0, socket_1.emitOrderUpdated)(subdomain, {
        id: order.id,
        order_number: order.order_number ?? null,
        price: Number(order.price) || 0,
        discount: Number(order.discount) || 0,
        tax: Number(order.tax) || 0,
        final_price: finalPrice,
        shiping_price: Number(order.shiping_price) || 0,
        payment_method: order.payment_method,
        payment_method_id: order.payment_method_id,
        transaction_id: order.transaction_id,
        receipt: order.receipt,
        customer_name: customerName,
        status: order.status,
        reject_reason: order.reject_reason ?? null,
        is_guest: order.is_guest,
        shiping: order.shiping,
        shiping_status: order.shiping_status ?? null,
        shipping_tracking_number: order.shipping_tracking_number ?? null,
        updatedAt: order.updatedAt || new Date(),
    });
    (0, socket_1.emitNewNotification)(subdomain, {
        id: notificationId,
        body: notificationBody,
        is_read: false,
        createdAt: createdNotification?.createdAt || new Date(),
    });
}
/**
 * Finalizes side effects (central order count, Bosta pickup, notifications) when an unpaid
 * gateway order transitions from "faild" to "approve" via payment callback.
 */
async function finalizeConfirmedGatewayOrder(params) {
    const { db, subdomain, tenantId, order } = params;
    if (tenantId) {
        await (0, orderLimitService_1.recordTenantCheckoutOrder)(tenantId);
    }
    let customerName = order.customer_name || "Customer";
    let customerPhone = order.customer_phone || "";
    let webhookPhone = order.customer_phone || "";
    let customerEmail = null;
    if (order.customer_id) {
        const [cust] = await db
            .select({
            name: schema_1.customers.name,
            phone: schema_1.customers.phone,
            whats_app: schema_1.customers.whats_app,
            email: schema_1.customers.email,
        })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.id, order.customer_id))
            .limit(1);
        if (cust) {
            customerName = cust.name;
            customerPhone = cust.phone;
            webhookPhone = cust.whats_app?.trim() || cust.phone;
            customerEmail = cust.email;
        }
    }
    let latestOrder = order;
    if ((0, boostaService_1.isBoostaShipping)(order.shiping) && !order.shipping_tracking_number && order.address_id) {
        try {
            const [addr] = await db
                .select({
                city_id: schema_1.addresses.city_id,
                zone_id: schema_1.addresses.zone_id,
                building_num: schema_1.addresses.building_num,
                floor: schema_1.addresses.floor,
                street: schema_1.addresses.street,
                address: schema_1.addresses.address,
                additional_data: schema_1.addresses.additional_data,
            })
                .from(schema_1.addresses)
                .where((0, drizzle_orm_1.eq)(schema_1.addresses.id, order.address_id))
                .limit(1);
            if (addr) {
                const items = await db
                    .select({ quantity: schema_1.orderItems.quantity })
                    .from(schema_1.orderItems)
                    .where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, order.id));
                const itemsCount = items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
                const boostaResult = await (0, boostaService_1.createBostaDelivery)({
                    db,
                    orderId: order.id,
                    codAmount: 0,
                    itemsCount,
                    receiver: {
                        name: customerName,
                        phone: customerPhone,
                        email: customerEmail,
                    },
                    address: addr,
                });
                await db
                    .update(schema_1.orders)
                    .set({
                    shiping_status: "pickup_requested",
                    shipping_tracking_number: boostaResult.tracking_number,
                })
                    .where((0, drizzle_orm_1.eq)(schema_1.orders.id, order.id));
                latestOrder = {
                    ...order,
                    shiping_status: "pickup_requested",
                    shipping_tracking_number: boostaResult.tracking_number,
                };
            }
        }
        catch {
            // Do not fail payment confirmation if Bosta pickup creation encounters an external error.
        }
    }
    await notifyOrderConfirmed({
        db,
        subdomain,
        order: latestOrder,
        customerName,
        customerPhone: webhookPhone,
    });
}
/**
 * Increments products.seller_count by each order item's quantity when an order is approved.
 */
async function incrementProductSellerCountForOrder(db, orderId) {
    const items = await db
        .select({
        product_id: schema_1.orderItems.product_id,
        bundle_id: schema_1.orderItems.bundle_id,
        quantity: schema_1.orderItems.quantity,
    })
        .from(schema_1.orderItems)
        .where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, orderId));
    if (items.length === 0)
        return;
    const bundleIds = Array.from(new Set(items.map((i) => i.bundle_id).filter((id) => Boolean(id))));
    const bundleItemsRows = bundleIds.length > 0
        ? await db
            .select({ bundle_id: schema_1.bundleItems.bundle_id, product_id: schema_1.bundleItems.product_id })
            .from(schema_1.bundleItems)
            .where((0, drizzle_orm_1.inArray)(schema_1.bundleItems.bundle_id, bundleIds))
        : [];
    const productsByBundle = new Map();
    for (const bi of bundleItemsRows) {
        const list = productsByBundle.get(bi.bundle_id) ?? [];
        list.push(bi.product_id);
        productsByBundle.set(bi.bundle_id, list);
    }
    const qtyByProduct = new Map();
    for (const item of items) {
        const qty = Number(item.quantity) || 0;
        if (qty <= 0)
            continue;
        if (item.product_id) {
            qtyByProduct.set(item.product_id, (qtyByProduct.get(item.product_id) || 0) + qty);
        }
        else if (item.bundle_id) {
            for (const pid of productsByBundle.get(item.bundle_id) ?? []) {
                qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + qty);
            }
        }
    }
    for (const [productId, totalQty] of qtyByProduct.entries()) {
        await db
            .update(schema_1.products)
            .set({
            seller_count: (0, drizzle_orm_1.sql) `${schema_1.products.seller_count} + ${totalQty}`,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.products.id, productId));
    }
}
