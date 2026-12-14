import { Request, Response } from "express";
import { and, eq } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../../models/schema";
import { orderItems, orders, products } from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText } from "../../utils/localization";
import {
  calculateProductPricing,
  loadPricingMapsForProducts,
  round2,
} from "../../utils/pricing";

type EditInstruction = {
  action?: string;
  item_index?: number;
  product_name?: string;
  quantity?: number;
  new_quantity?: number;
};

type SnapshotItem = {
  index?: number;
  platform_item_id?: string | null;
  product_id?: string | null;
  name?: string;
};

function resolveWebhookOrderId(req: Request): string {
  const raw =
    (typeof req.query.id === "string" ? req.query.id : "") ||
    (typeof req.body?.order_id === "string" ? req.body.order_id : "") ||
    (typeof req.body?.id === "string" ? req.body.id : "");
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new BadRequest("Order ID is required");
  }
  return trimmed;
}

function matchesProductName(
  productNameObj: { [key: string]: string } | null | undefined,
  searchName: string
): boolean {
  if (!productNameObj || !searchName) return false;
  const target = searchName.trim().toLowerCase();
  return Object.values(productNameObj).some((val) => {
    const candidate = String(val || "").trim().toLowerCase();
    return candidate === target || candidate.includes(target) || target.includes(candidate);
  });
}

async function findPublishedProductByName(
  db: MySql2Database<typeof tenantSchema>,
  productName: string
) {
  const allPublished = await db
    .select({
      id: products.id,
      name: products.name,
      price: products.price,
      tax_id: products.tax_id,
      discount_id: products.discount_id,
      flash_discount_id: products.flash_discount_id,
    })
    .from(products)
    .where(eq(products.published, true));

  return allPublished.find((p) => matchesProductName(p.name, productName)) || null;
}

async function recalculateAndFormatOrder(
  db: MySql2Database<typeof tenantSchema>,
  orderId: string,
  shippingPrice: number
) {
  const currentItems = await db
    .select({
      id: orderItems.id,
      product_id: orderItems.product_id,
      product_name: products.name,
      quantity: orderItems.quantity,
      price: orderItems.price,
      discount: orderItems.discount,
      tax: orderItems.tax,
      final_price: orderItems.final_price,
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.product_id, products.id))
    .where(eq(orderItems.order_id, orderId));

  let totalPrice = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let totalItemsFinal = 0;

  for (const item of currentItems) {
    totalPrice += Number(item.price) || 0;
    totalDiscount += Number(item.discount) || 0;
    totalTax += Number(item.tax) || 0;
    totalItemsFinal += Number(item.final_price) || 0;
  }

  const finalPrice = round2(totalItemsFinal + shippingPrice);

  await db
    .update(orders)
    .set({
      price: round2(totalPrice).toFixed(2),
      discount: round2(totalDiscount).toFixed(2),
      tax: round2(totalTax).toFixed(2),
      final_price: finalPrice.toFixed(2),
    })
    .where(eq(orders.id, orderId));

  const formattedItems = currentItems.map((item) => ({
    id: item.id,
    product_id: item.product_id,
    name: getLocalizedText(item.product_name, "ar"),
    quantity: item.quantity,
    price: item.quantity > 0 ? round2(Number(item.final_price) / item.quantity) : 0,
    total: round2(Number(item.final_price)),
  }));

  return { finalPrice, formattedItems };
}

export async function webhookConfirmOrder(req: Request, res: Response) {
  const db = req.db;
  const orderId = resolveWebhookOrderId(req);

  const [existing] = await db
    .select({ id: orders.id, status: orders.status })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);

  if (!existing) throw new NotFound("Order not found");

  if (existing.status !== "pending") {
    throw new BadRequest("Only pending orders can be changed to confirmed");
  }

  await db
    .update(orders)
    .set({ status: "confirmed", reject_reason: null })
    .where(eq(orders.id, orderId));

  return SuccessResponse(
    res,
    {
      message: "Order confirmed successfully",
      order_id: orderId,
      status: "confirmed",
    },
    200
  );
}

export async function webhookRejectOrder(req: Request, res: Response) {
  const db = req.db;
  const orderId = resolveWebhookOrderId(req);
  const reason =
    typeof req.body?.reject_reason === "string" && req.body.reject_reason.trim()
      ? req.body.reject_reason.trim()
      : "Canceled by customer via WhatsApp";

  const [existing] = await db
    .select({ id: orders.id, status: orders.status })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);

  if (!existing) throw new NotFound("Order not found");

  if (existing.status !== "pending") {
    throw new BadRequest("Only pending orders can be changed to confirmed");
  }

  await db
    .update(orders)
    .set({ status: "canceled", reject_reason: reason })
    .where(eq(orders.id, orderId));

  return SuccessResponse(
    res,
    {
      message: "Order canceled successfully",
      order_id: orderId,
      status: "canceled",
      reject_reason: reason,
    },
    200
  );
}

export async function webhookEditOrder(req: Request, res: Response) {
  const db = req.db;
  const orderId = resolveWebhookOrderId(req);
  const edits = Array.isArray(req.body?.edits) ? (req.body.edits as EditInstruction[]) : [];
  const snapshot = Array.isArray(req.body?.items_snapshot)
    ? (req.body.items_snapshot as SnapshotItem[])
    : [];

  const [order] = await db
    .select({ id: orders.id, status: orders.status, shiping_price: orders.shiping_price })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);

  if (!order) throw new NotFound("Order not found");

  if (order.status !== "pending") {
    throw new BadRequest("Only pending orders can be edited");
  }

  const currentItems = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.order_id, orderId));

  const findTargetOrderItem = (itemIndex?: number) => {
    if (!itemIndex || itemIndex < 1) return null;
    const snap = snapshot.find((s) => s.index === itemIndex) || snapshot[itemIndex - 1];
    if (snap?.platform_item_id) {
      const byId = currentItems.find((i) => i.id === snap.platform_item_id);
      if (byId) return byId;
    }
    if (snap?.product_id) {
      const byProduct = currentItems.find((i) => i.product_id === snap.product_id);
      if (byProduct) return byProduct;
    }
    return currentItems[itemIndex - 1] || null;
  };

  for (const edit of edits) {
    const action = edit.action || "";

    if (action === "remove_item") {
      const target = findTargetOrderItem(edit.item_index);
      if (target) {
        await db.delete(orderItems).where(and(eq(orderItems.id, target.id), eq(orderItems.order_id, orderId)));
      }
      continue;
    }

    if (action === "update_quantity") {
      const target = findTargetOrderItem(edit.item_index);
      const newQty = Number(edit.new_quantity ?? edit.quantity ?? 0);
      if (target && newQty > 0 && target.quantity > 0) {
        const unitPrice = Number(target.price) / target.quantity;
        const unitDiscount = Number(target.discount) / target.quantity;
        const unitTax = Number(target.tax) / target.quantity;
        const unitFinal = Number(target.final_price) / target.quantity;

        await db
          .update(orderItems)
          .set({
            quantity: newQty,
            price: round2(unitPrice * newQty).toFixed(2),
            discount: round2(unitDiscount * newQty).toFixed(2),
            tax: round2(unitTax * newQty).toFixed(2),
            final_price: round2(unitFinal * newQty).toFixed(2),
          })
          .where(eq(orderItems.id, target.id));
      }
      continue;
    }

    if (action === "add_item" && edit.product_name) {
      const qty = Math.max(1, Number(edit.quantity ?? 1));
      const matched = await findPublishedProductByName(db, edit.product_name);
      if (matched) {
        const { taxMap, discountMap, flashDiscountMap } = await loadPricingMapsForProducts(db, [matched]);
        const pricing = calculateProductPricing(
          matched.price,
          matched.tax_id ? taxMap.get(matched.tax_id) : null,
          matched.flash_discount_id ? flashDiscountMap.get(matched.flash_discount_id) : null,
          matched.discount_id ? discountMap.get(matched.discount_id) : null
        );
        await db.insert(orderItems).values({
          order_id: orderId,
          product_id: matched.id,
          value_ids: [],
          quantity: qty,
          price: round2(pricing.price * qty).toFixed(2),
          discount: round2(pricing.discount * qty).toFixed(2),
          tax: round2(pricing.tax * qty).toFixed(2),
          final_price: round2(pricing.final_price * qty).toFixed(2),
        });
      }
      continue;
    }

    if (action === "replace_item" && edit.product_name) {
      const target = findTargetOrderItem(edit.item_index);
      const qty = Math.max(1, Number(edit.quantity ?? edit.new_quantity ?? 1));
      const matched = await findPublishedProductByName(db, edit.product_name);
      if (target && matched) {
        const { taxMap, discountMap, flashDiscountMap } = await loadPricingMapsForProducts(db, [matched]);
        const pricing = calculateProductPricing(
          matched.price,
          matched.tax_id ? taxMap.get(matched.tax_id) : null,
          matched.flash_discount_id ? flashDiscountMap.get(matched.flash_discount_id) : null,
          matched.discount_id ? discountMap.get(matched.discount_id) : null
        );
        await db
          .update(orderItems)
          .set({
            product_id: matched.id,
            value_ids: [],
            quantity: qty,
            price: round2(pricing.price * qty).toFixed(2),
            discount: round2(pricing.discount * qty).toFixed(2),
            tax: round2(pricing.tax * qty).toFixed(2),
            final_price: round2(pricing.final_price * qty).toFixed(2),
          })
          .where(eq(orderItems.id, target.id));
      }
    }
  }

  const { finalPrice, formattedItems } = await recalculateAndFormatOrder(
    db,
    orderId,
    Number(order.shiping_price) || 0
  );

  return SuccessResponse(
    res,
    {
      message: "Order edited successfully",
      order_id: orderId,
      total: finalPrice,
      items: formattedItems,
    },
    200
  );
}
