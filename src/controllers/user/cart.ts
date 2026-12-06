import { Request, Response } from "express";
import { and, eq, inArray } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import { randomUUID } from "crypto";
import * as tenantSchema from "../../models/schema";
import {
  bundles,
  bundleItems,
  orderCart,
  orderProduct,
  products,
  values,
} from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText } from "../../utils/localization";
import {
  CartOwner,
  assertCartOwnership,
  findCartByOwner,
  resolveCartOwner,
} from "../../utils/cartOwner";
import {
  areValueIdSetsEqual,
  parseValueIds,
} from "../../utils/pricing";
import {
  validateAndPriceBundleOrder,
} from "../../services/bundleOrderService";
import {
  computeOrderProductTotals,
  isCartStale24h,
  recalculateOrderCart,
  syncCartWithLiveCatalog,
} from "../../services/cartSyncService";

async function findOwnedCartItem(
  db: MySql2Database<typeof tenantSchema>,
  itemId: string,
  owner: CartOwner
) {
  const [existing] = await db
    .select()
    .from(orderProduct)
    .where(eq(orderProduct.id, itemId))
    .limit(1);

  if (!existing) throw new NotFound("Cart item not found");

  const [cart] = await db
    .select()
    .from(orderCart)
    .where(eq(orderCart.id, existing.order_cart_id))
    .limit(1);

  if (!cart) throw new NotFound("Order cart not found");
  assertCartOwnership(cart, owner);

  return existing;
}

async function formatCartPayload(
  db: MySql2Database<typeof tenantSchema>,
  cartId: string,
  lang?: string
) {
  const [cart] = await db.select().from(orderCart).where(eq(orderCart.id, cartId)).limit(1);
  if (!cart) return null;

  const items = await db
    .select({
      id: orderProduct.id,
      product_id: orderProduct.product_id,
      product_name: products.name,
      product_image: products.image,
      bundle_id: orderProduct.bundle_id,
      bundle_name: bundles.name,
      bundle_image: bundles.image,
      value_ids: orderProduct.value_ids,
      quantity: orderProduct.quantity,
      price: orderProduct.price,
      discount: orderProduct.discount,
      tax: orderProduct.tax,
      final_price: orderProduct.final_price,
    })
    .from(orderProduct)
    .leftJoin(products, eq(orderProduct.product_id, products.id))
    .leftJoin(bundles, eq(orderProduct.bundle_id, bundles.id))
    .where(eq(orderProduct.order_cart_id, cartId));

  const bundleIds = Array.from(
    new Set(items.map((item) => item.bundle_id).filter((id): id is string => Boolean(id)))
  );
  const bundleItemsRows =
    bundleIds.length > 0
      ? await db.select().from(bundleItems).where(inArray(bundleItems.bundle_id, bundleIds))
      : [];

  const bundleProductIds = Array.from(new Set(bundleItemsRows.map((bi) => bi.product_id)));
  const allValueIds = Array.from(
    new Set([
      ...items.flatMap((item) => parseValueIds(item.value_ids)),
      ...bundleItemsRows.flatMap((bi) => parseValueIds(bi.values_ids)),
    ])
  );

  const [valueRows, bundleProductRows] = await Promise.all([
    allValueIds.length > 0
      ? db
          .select({ id: values.id, name: values.name })
          .from(values)
          .where(inArray(values.id, allValueIds))
      : Promise.resolve([]),
    bundleProductIds.length > 0
      ? db
          .select({ id: products.id, name: products.name })
          .from(products)
          .where(inArray(products.id, bundleProductIds))
      : Promise.resolve([]),
  ]);

  const valueMap = new Map(valueRows.map((v) => [v.id, getLocalizedText(v.name, lang)]));
  const bundleProductMap = new Map(
    bundleProductRows.map((p) => [p.id, getLocalizedText(p.name, lang)])
  );

  const bundleItemsMap = new Map<string, typeof bundleItemsRows>();
  for (const bi of bundleItemsRows) {
    const list = bundleItemsMap.get(bi.bundle_id) ?? [];
    list.push(bi);
    bundleItemsMap.set(bi.bundle_id, list);
  }

  return {
    order_cart: {
      id: cart.id,
      price: Number(cart.price),
      discount: Number(cart.discount),
      tax: Number(cart.tax),
      final_price: Number(cart.final_price),
      customer_id: cart.customer_id,
      unique_key: cart.unique_key,
      order_products: items.map((item) => {
        const valIds = parseValueIds(item.value_ids);
        const formattedBundle = item.bundle_id
          ? {
              id: item.bundle_id,
              name: getLocalizedText(item.bundle_name, lang),
              bundle_items: (bundleItemsMap.get(item.bundle_id) ?? []).map((bi) => {
                const biValIds = parseValueIds(bi.values_ids);
                return {
                  id: bi.id,
                  product: {
                    id: bi.product_id,
                    name: bundleProductMap.get(bi.product_id) || "",
                  },
                  values: biValIds.map((vid) => ({
                    id: vid,
                    name: valueMap.get(vid) || "",
                  })),
                };
              }),
            }
          : null;

        return {
          id: item.id,
          product_id: item.product_id,
          bundle_id: item.bundle_id,
          name: item.bundle_id
            ? getLocalizedText(item.bundle_name, lang)
            : getLocalizedText(item.product_name, lang),
          image: item.bundle_id ? item.bundle_image : item.product_image,
          quantity: item.quantity,
          price: Number(item.price),
          discount: Number(item.discount),
          tax: Number(item.tax),
          final_price: Number(item.final_price),
          value_ids: valIds,
          values: valIds.map((vid) => ({
            id: vid,
            name: valueMap.get(vid) || "",
          })),
          bundle: formattedBundle,
        };
      }),
    },
  };
}

// 1. Fetch OrderCart (with joined OrderProduct, localized name & values name)
export async function getCart(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const owner = await resolveCartOwner(req);

  const cart = await findCartByOwner(db, owner);
  if (!cart) {
    return SuccessResponse(res, { order_cart: null }, 200);
  }

  if (isCartStale24h(cart.updatedAt)) {
    await syncCartWithLiveCatalog(db, cart.id);
  }

  const payload = await formatCartPayload(db, cart.id, lang);
  return SuccessResponse(res, payload, 200);
}

// 2. Add Item to OrderCart (computes price, discount, tax, final_price server-side)
export async function addToCart(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const owner = await resolveCartOwner(req);

  const { product_id, bundle_id, value_ids = [], quantity = 1 } = req.body as {
    product_id?: string;
    bundle_id?: string;
    value_ids?: string[];
    quantity?: number;
  };

  let cart = await findCartByOwner(db, owner);
  let cartId = cart?.id;

  if (bundle_id) {
    const existingBundleRows = cartId
      ? await db
          .select()
          .from(orderProduct)
          .where(and(eq(orderProduct.order_cart_id, cartId), eq(orderProduct.bundle_id, bundle_id)))
          .limit(1)
      : [];
    const existingBundleMatch = existingBundleRows[0];
    const targetQty = existingBundleMatch ? existingBundleMatch.quantity + quantity : quantity;
    const computed = await validateAndPriceBundleOrder(db, bundle_id, targetQty, lang);

    if (!cartId) {
      cartId = randomUUID();
      await db.insert(orderCart).values({
        id: cartId,
        customer_id: owner.customerId,
        unique_key: owner.uniqueKey,
        price: "0.00",
        discount: "0.00",
        tax: "0.00",
        final_price: "0.00",
      });
    }

    if (existingBundleMatch) {
      await db
        .update(orderProduct)
        .set({
          quantity: targetQty,
          price: computed.price,
          tax: computed.tax,
          discount: computed.discount,
          final_price: computed.final_price,
        })
        .where(eq(orderProduct.id, existingBundleMatch.id));
    } else {
      await db.insert(orderProduct).values({
        order_cart_id: cartId,
        product_id: null,
        bundle_id,
        value_ids: [],
        quantity: targetQty,
        price: computed.price,
        tax: computed.tax,
        discount: computed.discount,
        final_price: computed.final_price,
      });
    }

    await recalculateOrderCart(db, cartId);
    const payload = await formatCartPayload(db, cartId, lang);
    return SuccessResponse(res, payload, 201);
  }

  const existingItems = cartId
    ? await db
        .select()
        .from(orderProduct)
        .where(and(eq(orderProduct.order_cart_id, cartId), eq(orderProduct.product_id, product_id!)))
    : [];

  const existingMatch = existingItems.find((item) =>
    areValueIdSetsEqual(item.value_ids, value_ids)
  );

  const targetQty = existingMatch ? existingMatch.quantity + quantity : quantity;
  const computed = await computeOrderProductTotals(db, product_id!, value_ids, targetQty, lang);

  if (!cartId) {
    cartId = randomUUID();
    await db.insert(orderCart).values({
      id: cartId,
      customer_id: owner.customerId,
      unique_key: owner.uniqueKey,
      price: "0.00",
      discount: "0.00",
      tax: "0.00",
      final_price: "0.00",
    });
  }

  if (existingMatch) {
    await db
      .update(orderProduct)
      .set({
        quantity: targetQty,
        price: computed.price,
        tax: computed.tax,
        discount: computed.discount,
        final_price: computed.final_price,
      })
      .where(eq(orderProduct.id, existingMatch.id));
  } else {
    await db.insert(orderProduct).values({
      order_cart_id: cartId,
      product_id,
      value_ids: computed.normalizedValueIds,
      quantity: targetQty,
      price: computed.price,
      tax: computed.tax,
      discount: computed.discount,
      final_price: computed.final_price,
    });
  }

  await recalculateOrderCart(db, cartId);

  const payload = await formatCartPayload(db, cartId, lang);
  return SuccessResponse(res, payload, 201);
}

// 3. Update OrderProduct in OrderCart (verifies ownership, recalculates server-side)
export async function updateCartItem(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = extractLang(req);
  const owner = await resolveCartOwner(req);

  const { quantity, value_ids } = req.body as {
    quantity?: number;
    value_ids?: string[];
  };

  const existing = await findOwnedCartItem(db, id, owner);

  const nextQty = quantity ?? existing.quantity;

  if (existing.bundle_id) {
    const computed = await validateAndPriceBundleOrder(db, existing.bundle_id, nextQty, lang);

    await db
      .update(orderProduct)
      .set({
        quantity: nextQty,
        price: computed.price,
        tax: computed.tax,
        discount: computed.discount,
        final_price: computed.final_price,
      })
      .where(eq(orderProduct.id, id));

    await recalculateOrderCart(db, existing.order_cart_id);
    const payload = await formatCartPayload(db, existing.order_cart_id, lang);
    return SuccessResponse(res, payload, 200);
  }

  const nextValueIds =
    value_ids !== undefined ? value_ids : parseValueIds(existing.value_ids);

  const computed = await computeOrderProductTotals(
    db,
    existing.product_id!,
    nextValueIds,
    nextQty,
    lang
  );

  await db
    .update(orderProduct)
    .set({
      quantity: nextQty,
      value_ids: computed.normalizedValueIds,
      price: computed.price,
      tax: computed.tax,
      discount: computed.discount,
      final_price: computed.final_price,
    })
    .where(eq(orderProduct.id, id));

  await recalculateOrderCart(db, existing.order_cart_id);

  const payload = await formatCartPayload(db, existing.order_cart_id, lang);
  return SuccessResponse(res, payload, 200);
}

// 4. Delete OrderProduct from OrderCart (verifies ownership, recalculates cart totals)
export async function removeCartItem(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = extractLang(req);
  const owner = await resolveCartOwner(req);

  const existing = await findOwnedCartItem(db, id, owner);

  await db.delete(orderProduct).where(eq(orderProduct.id, id));
  await recalculateOrderCart(db, existing.order_cart_id);

  const payload = await formatCartPayload(db, existing.order_cart_id, lang);
  return SuccessResponse(res, payload, 200);
}

// 5. Delete entire OrderCart (verifies ownership)
export async function clearCart(req: Request, res: Response) {
  const db = req.db;
  const owner = await resolveCartOwner(req);

  const cart = await findCartByOwner(db, owner);
  if (!cart) throw new NotFound("Order cart not found");

  await db.delete(orderCart).where(eq(orderCart.id, cart.id));

  return SuccessResponse(res, { message: "Order cart deleted successfully" }, 200);
}
