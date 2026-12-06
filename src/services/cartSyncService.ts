import { and, eq, inArray } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import {
  bundles,
  bundleItems,
  orderCart,
  orderProduct,
  products,
  productValues,
  taxes,
} from "../models/schema";
import { NotFound } from "../Errors";
import {
  areValueIdSetsEqual,
  assertProductStock,
  calculateProductPricing,
  findMatchingVariant,
  loadApplicablePriceTiers,
  loadPricingMapsForProducts,
  normalizeValueIds,
  parseValueIds,
  PricingRule,
  resolveTieredTotalBasePrice,
  round2,
} from "../utils/pricing";
import { getLocalizedValueNames } from "./bundleOrderService";

export const CART_STALE_MS = 24 * 60 * 60 * 1000;

export function isCartStale24h(updatedAt: Date | string): boolean {
  const updatedMs = new Date(updatedAt).getTime();
  if (Number.isNaN(updatedMs)) return false;
  return Date.now() - updatedMs >= CART_STALE_MS;
}

export async function computeOrderProductTotals(
  db: MySql2Database<typeof tenantSchema>,
  productId: string,
  valueIds: string[],
  quantity: number,
  lang?: string
) {
  const [product] = await db
    .select({
      id: products.id,
      name: products.name,
      stock: products.stock,
      related_stock: products.related_stock,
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
  let variantId: string | null = null;
  let variantQuantity: number | null = null;

  if (normalizedValueIds.length > 0) {
    const variant = await findMatchingVariant(db, productId, normalizedValueIds);
    if (!variant) throw new NotFound("Product variant not found");
    unitBasePrice = variant.price;
    variantId = variant.id;
    variantQuantity = variant.quantity;
  }

  const valueNames = await getLocalizedValueNames(db, normalizedValueIds, lang);

  assertProductStock({
    productName: product.name,
    productStock: product.stock,
    relatedStock: product.related_stock,
    requestedQuantity: quantity,
    variantQuantity,
    valueNames,
    lang,
  });

  const [{ taxMap, discountMap, flashDiscountMap }, tiers] = await Promise.all([
    loadPricingMapsForProducts(db, [product]),
    loadApplicablePriceTiers(db, productId, variantId),
  ]);

  const taxRule = product.tax_id ? taxMap.get(product.tax_id) : null;
  const flashRule = product.flash_discount_id ? flashDiscountMap.get(product.flash_discount_id) : null;
  const discountRule = product.discount_id ? discountMap.get(product.discount_id) : null;

  let price: number;
  let tax: number;
  let discount: number;
  let final_price: number;

  if (tiers.length > 0) {
    const totalBasePrice = resolveTieredTotalBasePrice(unitBasePrice, quantity, tiers);
    const totalPricing = calculateProductPricing(totalBasePrice, taxRule, flashRule, discountRule);
    price = totalPricing.price;
    tax = totalPricing.tax;
    discount = totalPricing.discount;
    final_price = totalPricing.final_price;
  } else {
    const unitPricing = calculateProductPricing(unitBasePrice, taxRule, flashRule, discountRule);
    price = round2(unitPricing.price * quantity);
    tax = round2(unitPricing.tax * quantity);
    discount = round2(unitPricing.discount * quantity);
    final_price = Math.max(0, round2(price + tax - discount));
  }

  return {
    normalizedValueIds,
    price: price.toFixed(2),
    tax: tax.toFixed(2),
    discount: discount.toFixed(2),
    final_price: final_price.toFixed(2),
  };
}

export async function recalculateOrderCart(
  db: MySql2Database<typeof tenantSchema>,
  cartId: string
): Promise<void> {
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

async function computeLiveBundleTotals(
  db: MySql2Database<typeof tenantSchema>,
  bundleId: string,
  quantity: number
): Promise<{
  remove: boolean;
  price?: string;
  tax?: string;
  discount?: string;
  final_price?: string;
}> {
  const [bundle] = await db
    .select()
    .from(bundles)
    .where(and(eq(bundles.id, bundleId), eq(bundles.status, true)))
    .limit(1);

  if (!bundle) return { remove: true };

  const items = await db
    .select()
    .from(bundleItems)
    .where(eq(bundleItems.bundle_id, bundleId));

  const productIds = Array.from(new Set(items.map((i) => i.product_id)));
  const [productRows, variantRows, taxRows] = await Promise.all([
    productIds.length > 0
      ? db
          .select({
            id: products.id,
            stock: products.stock,
            related_stock: products.related_stock,
          })
          .from(products)
          .where(inArray(products.id, productIds))
      : Promise.resolve([]),
    productIds.length > 0
      ? db
          .select({
            product_id: productValues.product_id,
            value_ids: productValues.value_ids,
            quantity: productValues.quantity,
          })
          .from(productValues)
          .where(inArray(productValues.product_id, productIds))
      : Promise.resolve([]),
    bundle.tax_id
      ? db
          .select({ id: taxes.id, type: taxes.type, amount: taxes.amount, status: taxes.status })
          .from(taxes)
          .where(and(eq(taxes.id, bundle.tax_id), eq(taxes.status, true)))
          .limit(1)
      : Promise.resolve([]),
  ]);

  const productMap = new Map(productRows.map((p) => [p.id, p]));
  const variantsByProduct = new Map<string, Array<{ value_ids: unknown; quantity: number }>>();
  for (const v of variantRows) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push({ value_ids: v.value_ids, quantity: v.quantity });
    variantsByProduct.set(v.product_id, list);
  }

  for (const item of items) {
    const product = productMap.get(item.product_id);
    if (!product) return { remove: true };

    const itemValueIds = parseValueIds(item.values_ids);
    let variantQty: number | null = null;
    if (itemValueIds.length > 0) {
      const variants = variantsByProduct.get(item.product_id) ?? [];
      const variant = variants.find((v) => areValueIdSetsEqual(v.value_ids, itemValueIds));
      if (!variant) return { remove: true };
      variantQty = variant.quantity;
    }

    if (product.related_stock) {
      if (product.stock <= 0 || (variantQty !== null && variantQty <= 0)) {
        return { remove: true };
      }
    }
  }

  const taxRule: PricingRule | null = taxRows[0]
    ? { type: taxRows[0].type, amount: taxRows[0].amount, status: taxRows[0].status }
    : null;
  const unitPricing = calculateProductPricing(bundle.price, taxRule, null, null);
  const price = round2(unitPricing.price * quantity);
  const tax = round2(unitPricing.tax * quantity);
  const final_price = Math.max(0, round2(price + tax));

  return {
    remove: false,
    price: price.toFixed(2),
    tax: tax.toFixed(2),
    discount: "0.00",
    final_price: final_price.toFixed(2),
  };
}

/**
 * Re-validates all items in an order_cart against live catalog prices, taxes,
 * discounts, flash discounts, and stock.
 * Removes unavailable or out-of-stock (when related_stock is true) items,
 * updates changed prices, and recalculates order_cart totals.
 */
export async function syncCartWithLiveCatalog(
  db: MySql2Database<typeof tenantSchema>,
  cartId: string
): Promise<{ changed: boolean; removedCount: number }> {
  const items = await db
    .select()
    .from(orderProduct)
    .where(eq(orderProduct.order_cart_id, cartId));

  if (items.length === 0) return { changed: false, removedCount: 0 };

  const idsToRemove: string[] = [];
  let hasChanges = false;

  for (const item of items) {
    if (item.bundle_id) {
      const live = await computeLiveBundleTotals(db, item.bundle_id, item.quantity);
      if (live.remove) {
        idsToRemove.push(item.id);
        hasChanges = true;
        continue;
      }

      if (
        Number(item.price).toFixed(2) !== live.price ||
        Number(item.tax).toFixed(2) !== live.tax ||
        Number(item.discount).toFixed(2) !== live.discount ||
        Number(item.final_price).toFixed(2) !== live.final_price
      ) {
        await db
          .update(orderProduct)
          .set({
            price: live.price!,
            tax: live.tax!,
            discount: live.discount!,
            final_price: live.final_price!,
          })
          .where(eq(orderProduct.id, item.id));
        hasChanges = true;
      }
      continue;
    }

    if (!item.product_id) {
      idsToRemove.push(item.id);
      hasChanges = true;
      continue;
    }

    const [product] = await db
      .select({
        id: products.id,
        stock: products.stock,
        related_stock: products.related_stock,
        price: products.price,
        tax_id: products.tax_id,
        discount_id: products.discount_id,
        flash_discount_id: products.flash_discount_id,
      })
      .from(products)
      .where(and(eq(products.id, item.product_id), eq(products.published, true)))
      .limit(1);

    if (!product) {
      idsToRemove.push(item.id);
      hasChanges = true;
      continue;
    }

    const valIds = parseValueIds(item.value_ids);
    let unitBasePrice: string | number = product.price;
    let variantId: string | null = null;
    let variantQty: number | null = null;

    if (valIds.length > 0) {
      const variant = await findMatchingVariant(db, item.product_id, valIds);
      if (!variant) {
        idsToRemove.push(item.id);
        hasChanges = true;
        continue;
      }
      unitBasePrice = variant.price;
      variantId = variant.id;
      variantQty = variant.quantity;
    }

    if (product.related_stock) {
      const available = variantQty !== null ? variantQty : product.stock;
      if (available <= 0) {
        idsToRemove.push(item.id);
        hasChanges = true;
        continue;
      }
    }

    const [{ taxMap, discountMap, flashDiscountMap }, tiers] = await Promise.all([
      loadPricingMapsForProducts(db, [product]),
      loadApplicablePriceTiers(db, item.product_id, variantId),
    ]);

    const taxRule = product.tax_id ? taxMap.get(product.tax_id) : null;
    const flashRule = product.flash_discount_id ? flashDiscountMap.get(product.flash_discount_id) : null;
    const discountRule = product.discount_id ? discountMap.get(product.discount_id) : null;

    let price: string;
    let tax: string;
    let discount: string;
    let final_price: string;

    if (tiers.length > 0) {
      const totalBasePrice = resolveTieredTotalBasePrice(unitBasePrice, item.quantity, tiers);
      const totalPricing = calculateProductPricing(totalBasePrice, taxRule, flashRule, discountRule);
      price = totalPricing.price.toFixed(2);
      tax = totalPricing.tax.toFixed(2);
      discount = totalPricing.discount.toFixed(2);
      final_price = totalPricing.final_price.toFixed(2);
    } else {
      const unitPricing = calculateProductPricing(unitBasePrice, taxRule, flashRule, discountRule);
      const linePrice = round2(unitPricing.price * item.quantity);
      const lineTax = round2(unitPricing.tax * item.quantity);
      const lineDiscount = round2(unitPricing.discount * item.quantity);
      price = linePrice.toFixed(2);
      tax = lineTax.toFixed(2);
      discount = lineDiscount.toFixed(2);
      final_price = Math.max(0, round2(linePrice + lineTax - lineDiscount)).toFixed(2);
    }

    if (
      Number(item.price).toFixed(2) !== price ||
      Number(item.tax).toFixed(2) !== tax ||
      Number(item.discount).toFixed(2) !== discount ||
      Number(item.final_price).toFixed(2) !== final_price
    ) {
      await db
        .update(orderProduct)
        .set({ price, tax, discount, final_price })
        .where(eq(orderProduct.id, item.id));
      hasChanges = true;
    }
  }

  if (idsToRemove.length > 0) {
    await db.delete(orderProduct).where(inArray(orderProduct.id, idsToRemove));
  }

  if (hasChanges) {
    await recalculateOrderCart(db, cartId);
  }

  return { changed: hasChanges, removedCount: idsToRemove.length };
}
