import { randomUUID } from "crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import { addresses, bundleItems, customers, notifications, orderItems, orders, products, settings } from "../models/schema";
import { createBostaDelivery, isBoostaShipping } from "./boostaService";
import { recordTenantCheckoutOrder } from "./orderLimitService";
import {
  emitBranchOnlineOrderCreated,
  emitBranchOnlineOrderUpdated,
  emitNewNotification,
  emitNewOrder,
  emitOrderUpdated,
} from "../utils/socket";
import { getLocalizedText } from "../utils/localization";
import { round2 } from "../utils/pricing";

export interface NotifyOrderParams {
  db: MySql2Database<typeof tenantSchema>;
  subdomain: string;
  order: typeof orders.$inferSelect;
  customerName: string;
  customerPhone?: string | null;
}

/**
 * Sends newly placed active orders to the Meta WhatsApp webhook (StoreWebhookController::handleCustom).
 */
export async function sendOrderToMetaWebhook(params: {
  db: MySql2Database<typeof tenantSchema>;
  order: typeof orders.$inferSelect;
  customerName: string;
  customerPhone?: string | null;
}): Promise<void> {
  const { db, order, customerName, customerPhone } = params;
  const phone = customerPhone?.trim() || order.customer_phone?.trim() || "";
  if (!phone) return;

  try {
    const [settingRow] = await db
      .select({
        api_key: settings.api_key,
        currency: settings.currency,
      })
      .from(settings)
      .limit(1);

    const apiKey = settingRow?.api_key?.trim();
    if (!apiKey) return;

    const currency = settingRow?.currency?.trim() || "EGP";
    const metaBaseUrl = (process.env.META_BASE_URL || "https://bcknd.smartego.org").replace(/\/+$/, "");

    const itemsRows = await db
      .select({
        id: orderItems.id,
        product_id: orderItems.product_id,
        product_name: products.name,
        quantity: orderItems.quantity,
        final_price: orderItems.final_price,
      })
      .from(orderItems)
      .innerJoin(products, eq(orderItems.product_id, products.id))
      .where(eq(orderItems.order_id, order.id));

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
        name: getLocalizedText(item.product_name, "ar"),
        quantity: item.quantity,
        price: item.quantity > 0 ? round2(Number(item.final_price) / item.quantity) : 0,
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
  } catch (err) {
    console.error("Failed to send order to Meta webhook:", err);
  }
}

/**
 * Inserts an admin notification and emits real-time socket events for an active order.
 */
export async function notifyOrderConfirmed(params: NotifyOrderParams): Promise<void> {
  const { db, subdomain, order, customerName, customerPhone } = params;
  const finalPrice = Number(order.final_price) || 0;
  const notificationId = randomUUID();
  const orderNumberLabel = order.order_number ?? order.id;
  const notificationBody = `Customer ${customerName} placed a new order (#${orderNumberLabel}) totaling ${finalPrice.toFixed(2)}.`;

  await db.insert(notifications).values({
    id: notificationId,
    body: notificationBody,
    is_read: false,
  });

  const [createdNotification] = await db
    .select()
    .from(notifications)
    .where(eq(notifications.id, notificationId))
    .limit(1);

  const newOrderPayload = {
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
    branchId: order.branch_id ?? null,
    handledByCashierId: order.handled_by_cashier_id ?? null,
    createdAt: order.createdAt || new Date(),
  };

  emitNewOrder(subdomain, newOrderPayload);
  if (order.branch_id && order.type === "online") {
    emitBranchOnlineOrderCreated(subdomain, order.branch_id, newOrderPayload);
  }

  emitNewNotification(subdomain, {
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
export async function notifyOrderUpdated(params: {
  db: MySql2Database<typeof tenantSchema>;
  subdomain: string;
  order: typeof orders.$inferSelect;
  customerName: string;
  action?: "updated" | "canceled";
}): Promise<void> {
  const { db, subdomain, order, customerName, action = "updated" } = params;
  const finalPrice = Number(order.final_price) || 0;
  const notificationId = randomUUID();
  const orderNumberLabel = order.order_number ?? order.id;
  const notificationBody =
    action === "canceled"
      ? `Customer ${customerName} canceled pending order (#${orderNumberLabel}) totaling ${finalPrice.toFixed(2)}.`
      : `Customer ${customerName} updated pending order (#${orderNumberLabel}) totaling ${finalPrice.toFixed(2)}.`;

  await db.insert(notifications).values({
    id: notificationId,
    body: notificationBody,
    is_read: false,
  });

  const [createdNotification] = await db
    .select()
    .from(notifications)
    .where(eq(notifications.id, notificationId))
    .limit(1);

  const updatedOrderPayload = {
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
    branchId: order.branch_id ?? null,
    handledByCashierId: order.handled_by_cashier_id ?? null,
    updatedAt: order.updatedAt || new Date(),
  };

  emitOrderUpdated(subdomain, updatedOrderPayload);
  if (order.branch_id && order.type === "online") {
    emitBranchOnlineOrderUpdated(subdomain, order.branch_id, updatedOrderPayload);
  }

  emitNewNotification(subdomain, {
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
export async function finalizeConfirmedGatewayOrder(params: {
  db: MySql2Database<typeof tenantSchema>;
  subdomain: string;
  tenantId?: string | null;
  order: typeof orders.$inferSelect;
}): Promise<void> {
  const { db, subdomain, tenantId, order } = params;

  if (tenantId) {
    await recordTenantCheckoutOrder(tenantId);
  }

  let customerName = order.customer_name || "Customer";
  let customerPhone = order.customer_phone || "";
  let webhookPhone = order.customer_phone || "";
  let customerEmail: string | null = null;

  if (order.customer_id) {
    const [cust] = await db
      .select({
        name: customers.name,
        phone: customers.phone,
        whats_app: customers.whats_app,
        email: customers.email,
      })
      .from(customers)
      .where(eq(customers.id, order.customer_id))
      .limit(1);

    if (cust) {
      customerName = cust.name;
      customerPhone = cust.phone;
      webhookPhone = cust.whats_app?.trim() || cust.phone;
      customerEmail = cust.email;
    }
  }

  let latestOrder = order;

  if (isBoostaShipping(order.shiping) && !order.shipping_tracking_number && order.address_id) {
    try {
      const [addr] = await db
        .select({
          city_id: addresses.city_id,
          zone_id: addresses.zone_id,
          building_num: addresses.building_num,
          floor: addresses.floor,
          street: addresses.street,
          address: addresses.address,
          additional_data: addresses.additional_data,
        })
        .from(addresses)
        .where(eq(addresses.id, order.address_id))
        .limit(1);

      if (addr) {
        const items = await db
          .select({ quantity: orderItems.quantity })
          .from(orderItems)
          .where(eq(orderItems.order_id, order.id));
        const itemsCount = items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);

        const boostaResult = await createBostaDelivery({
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
          .update(orders)
          .set({
            shiping_status: "pickup_requested",
            shipping_tracking_number: boostaResult.tracking_number,
          })
          .where(eq(orders.id, order.id));

        latestOrder = {
          ...order,
          shiping_status: "pickup_requested",
          shipping_tracking_number: boostaResult.tracking_number,
        };
      }
    } catch {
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
export async function incrementProductSellerCountForOrder(
  db: MySql2Database<typeof tenantSchema>,
  orderId: string
): Promise<void> {
  const items = await db
    .select({
      product_id: orderItems.product_id,
      bundle_id: orderItems.bundle_id,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(eq(orderItems.order_id, orderId));

  if (items.length === 0) return;

  const bundleIds = Array.from(
    new Set(items.map((i) => i.bundle_id).filter((id): id is string => Boolean(id)))
  );
  const bundleItemsRows =
    bundleIds.length > 0
      ? await db
          .select({ bundle_id: bundleItems.bundle_id, product_id: bundleItems.product_id })
          .from(bundleItems)
          .where(inArray(bundleItems.bundle_id, bundleIds))
      : [];

  const productsByBundle = new Map<string, string[]>();
  for (const bi of bundleItemsRows) {
    const list = productsByBundle.get(bi.bundle_id) ?? [];
    list.push(bi.product_id);
    productsByBundle.set(bi.bundle_id, list);
  }

  const qtyByProduct = new Map<string, number>();
  for (const item of items) {
    const qty = Number(item.quantity) || 0;
    if (qty <= 0) continue;
    if (item.product_id) {
      qtyByProduct.set(item.product_id, (qtyByProduct.get(item.product_id) || 0) + qty);
    } else if (item.bundle_id) {
      for (const pid of productsByBundle.get(item.bundle_id) ?? []) {
        qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + qty);
      }
    }
  }

  for (const [productId, totalQty] of qtyByProduct.entries()) {
    await db
      .update(products)
      .set({
        seller_count: sql`${products.seller_count} + ${totalQty}`,
      })
      .where(eq(products.id, productId));
  }
}
