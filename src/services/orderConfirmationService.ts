import { randomUUID } from "crypto";
import { eq, sql } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import { addresses, customers, notifications, orderItems, orders, products } from "../models/schema";
import { createBostaDelivery, isBoostaShipping } from "./boostaService";
import { recordTenantCheckoutOrder } from "./orderLimitService";
import { emitNewNotification, emitNewOrder } from "../utils/socket";

export interface NotifyOrderParams {
  db: MySql2Database<typeof tenantSchema>;
  subdomain: string;
  order: typeof orders.$inferSelect;
  customerName: string;
}

/**
 * Inserts an admin notification and emits real-time socket events for an active order.
 */
export async function notifyOrderConfirmed(params: NotifyOrderParams): Promise<void> {
  const { db, subdomain, order, customerName } = params;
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

  emitNewOrder(subdomain, {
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
  let customerEmail: string | null = null;

  if (order.customer_id) {
    const [cust] = await db
      .select({
        name: customers.name,
        phone: customers.phone,
        email: customers.email,
      })
      .from(customers)
      .where(eq(customers.id, order.customer_id))
      .limit(1);

    if (cust) {
      customerName = cust.name;
      customerPhone = cust.phone;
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
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(eq(orderItems.order_id, orderId));

  if (items.length === 0) return;

  const qtyByProduct = new Map<string, number>();
  for (const item of items) {
    const qty = Number(item.quantity) || 0;
    if (qty <= 0) continue;
    qtyByProduct.set(item.product_id, (qtyByProduct.get(item.product_id) || 0) + qty);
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
