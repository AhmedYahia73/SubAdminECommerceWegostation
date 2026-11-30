import { Request, Response } from "express";
import { and, eq, inArray } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import { randomUUID } from "crypto";
import * as tenantSchema from "../../models/schema";
import { customers, orderCart, orderProduct, products, values } from "../../models/schema";
import { BadRequest, ForbiddenError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText } from "../../utils/localization";
import {
  areValueIdSetsEqual,
  calculateProductPricing,
  findMatchingVariant,
  loadPricingMapsForProducts,
  normalizeValueIds,
  round2,
} from "../../utils/pricing";

interface CartOwner {
  isAuthenticated: boolean;
  customerId: string | null;
  uniqueKey: string | null;
}

function extractUniqueKey(req: Request): string {
  const fromQuery = typeof req.query?.unique_key === "string" ? req.query.unique_key.trim() : "";
  if (fromQuery) return fromQuery;

  const fromBody =
    req.body && typeof req.body.unique_key === "string" ? req.body.unique_key.trim() : "";
  if (fromBody) return fromBody;

  const fromHeader =
    typeof req.headers["x-unique-key"] === "string" ? req.headers["x-unique-key"].trim() : "";
  if (fromHeader) return fromHeader;

  return "";
}

/**
 * Resolves cart ownership:
 * - Authenticated request -> customer_id = req.user.id (verified in customers table)
 * - Unauthenticated request -> unique_key is required
 */
async function resolveCartOwner(req: Request): Promise<CartOwner> {
  const db = req.db;

  if (req.user?.id) {
    const [customer] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.id, req.user.id))
      .limit(1);

    if (!customer) {
      throw new NotFound("Customer not found");
    }

    return {
      isAuthenticated: true,
      customerId: customer.id,
      uniqueKey: null,
    };
  }

  const uniqueKey = extractUniqueKey(req);
  if (!uniqueKey) {
    throw new BadRequest("unique_key is required when not authenticated");
  }

  return {
    isAuthenticated: false,
    customerId: null,
    uniqueKey,
  };
}

async function findCartByOwner(
  db: MySql2Database<typeof tenantSchema>,
  owner: CartOwner
) {
  const condition = owner.isAuthenticated
    ? eq(orderCart.customer_id, owner.customerId!)
    : eq(orderCart.unique_key, owner.uniqueKey!);

  const [cart] = await db.select().from(orderCart).where(condition).limit(1);
  return cart || null;
}

function assertCartOwnership(cart: typeof orderCart.$inferSelect, owner: CartOwner) {
  if (owner.isAuthenticated) {
    if (cart.customer_id !== owner.customerId) {
      throw new ForbiddenError("You do not have permission to modify this cart");
    }
  } else if (cart.unique_key !== owner.uniqueKey) {
    throw new ForbiddenError("Invalid unique_key for this cart");
  }
}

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

async function computeOrderProductTotals(
  db: MySql2Database<typeof tenantSchema>,
  productId: string,
  valueIds: string[],
  quantity: number
) {
  const [product] = await db
    .select({
      id: products.id,
      price: products.price,
      tax_id: products.tax_id,
      discount_id: products.discount_id,
      flash_discount_id: products.flash_discount_id,
    })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.published, true)))
    .limit(1);

  if (!product) throw new NotFound("Product not found");

  const normalizedValueIds = normalizeValueIds(valueIds);
  let unitBasePrice: string | number = product.price;

  if (normalizedValueIds.length > 0) {
    const variant = await findMatchingVariant(db, productId, normalizedValueIds);
    if (!variant) throw new NotFound("Product variant not found");
    unitBasePrice = variant.price;
  }

  const { taxMap, discountMap, flashDiscountMap } = await loadPricingMapsForProducts(db, [product]);
  const unitPricing = calculateProductPricing(
    unitBasePrice,
    product.tax_id ? taxMap.get(product.tax_id) : null,
    product.flash_discount_id ? flashDiscountMap.get(product.flash_discount_id) : null,
    product.discount_id ? discountMap.get(product.discount_id) : null
  );

  const price = round2(unitPricing.price * quantity);
  const tax = round2(unitPricing.tax * quantity);
  const discount = round2(unitPricing.discount * quantity);
  const final_price = Math.max(0, round2(price + tax - discount));

  return {
    normalizedValueIds,
    price: price.toFixed(2),
    tax: tax.toFixed(2),
    discount: discount.toFixed(2),
    final_price: final_price.toFixed(2),
  };
}

async function recalculateOrderCart(
  db: MySql2Database<typeof tenantSchema>,
  cartId: string
) {
  const items = await db
    .select()
    .from(orderProduct)
    .where(eq(orderProduct.order_cart_id, cartId));

  let totalPrice = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let totalFinalPrice = 0;

  for (const item of items) {
    totalPrice += Number(item.price) || 0;
    totalDiscount += Number(item.discount) || 0;
    totalTax += Number(item.tax) || 0;
    totalFinalPrice += Number(item.final_price) || 0;
  }

  await db
    .update(orderCart)
    .set({
      price: round2(totalPrice).toFixed(2),
      discount: round2(totalDiscount).toFixed(2),
      tax: round2(totalTax).toFixed(2),
      final_price: round2(totalFinalPrice).toFixed(2),
    })
    .where(eq(orderCart.id, cartId));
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
      value_ids: orderProduct.value_ids,
      quantity: orderProduct.quantity,
      price: orderProduct.price,
      discount: orderProduct.discount,
      tax: orderProduct.tax,
      final_price: orderProduct.final_price,
    })
    .from(orderProduct)
    .innerJoin(products, eq(orderProduct.product_id, products.id))
    .where(eq(orderProduct.order_cart_id, cartId));

  const allValueIds = Array.from(
    new Set(items.flatMap((item) => (Array.isArray(item.value_ids) ? item.value_ids : [])))
  );

  const valueRows =
    allValueIds.length > 0
      ? await db
          .select({ id: values.id, name: values.name })
          .from(values)
          .where(inArray(values.id, allValueIds))
      : [];
  const valueMap = new Map(valueRows.map((v) => [v.id, getLocalizedText(v.name, lang)]));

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
        const valIds = Array.isArray(item.value_ids) ? item.value_ids : [];
        return {
          id: item.id,
          product_id: item.product_id,
          name: getLocalizedText(item.product_name, lang),
          image: item.product_image,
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

  const payload = await formatCartPayload(db, cart.id, lang);
  return SuccessResponse(res, payload, 200);
}

// 2. Add Item to OrderCart (computes price, discount, tax, final_price server-side)
export async function addToCart(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const owner = await resolveCartOwner(req);

  const { product_id, value_ids = [], quantity = 1 } = req.body as {
    product_id: string;
    value_ids?: string[];
    quantity?: number;
  };

  let cart = await findCartByOwner(db, owner);
  let cartId = cart?.id;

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

  const existingItems = await db
    .select()
    .from(orderProduct)
    .where(and(eq(orderProduct.order_cart_id, cartId), eq(orderProduct.product_id, product_id)));

  const existingMatch = existingItems.find((item) =>
    areValueIdSetsEqual(item.value_ids, value_ids)
  );

  const targetQty = existingMatch ? existingMatch.quantity + quantity : quantity;
  const computed = await computeOrderProductTotals(db, product_id, value_ids, targetQty);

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
  const nextValueIds =
    value_ids !== undefined
      ? value_ids
      : Array.isArray(existing.value_ids)
      ? existing.value_ids
      : [];

  const computed = await computeOrderProductTotals(
    db,
    existing.product_id,
    nextValueIds,
    nextQty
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
