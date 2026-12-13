import { and, eq, inArray, sql } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import {
  bundles,
  bundleItems,
  products,
  productValues,
  taxes,
  values,
} from "../models/schema";
import { BadRequest, NotFound } from "../Errors";
import { getLocalizedText } from "../utils/localization";
import {
  areValueIdSetsEqual,
  assertProductStock,
  calculateProductPricing,
  parseValueIds,
  PricingRule,
  round2,
} from "../utils/pricing";

export interface StockDeduction {
  productId: string;
  variantId: string | null;
  quantity: number;
}

export async function getLocalizedValueNames(
  db: MySql2Database<typeof tenantSchema>,
  valueIds: string[],
  lang?: string
): Promise<string[]> {
  if (valueIds.length === 0) return [];
  const rows = await db
    .select({ id: values.id, name: values.name })
    .from(values)
    .where(inArray(values.id, valueIds));
  const map = new Map(rows.map((r) => [r.id, getLocalizedText(r.name, lang)]));
  return valueIds.map((id) => map.get(id)).filter((n): n is string => Boolean(n));
}

export function buildInsufficientStockError(params: {
  productName: unknown;
  valueNames?: string[];
  availableStock: number;
  requestedQuantity: number;
  lang?: string;
}): BadRequest {
  const localizedProduct = getLocalizedText(params.productName, params.lang) || "Product";
  const valuesLabel =
    params.valueNames && params.valueNames.length > 0
      ? ` (${params.valueNames.join(", ")})`
      : "";
  return new BadRequest(
    `Insufficient stock for "${localizedProduct}"${valuesLabel}. Available: ${params.availableStock}, Requested: ${params.requestedQuantity}`
  );
}

/**
 * Validates stock for all items in a bundle (when product.related_stock is true),
 * calculates bundle price/tax/final_price * quantity, and returns stock deductions.
 */
export async function validateAndPriceBundleOrder(
  db: MySql2Database<typeof tenantSchema>,
  bundleId: string,
  quantity: number,
  lang?: string
): Promise<{
  price: string;
  tax: string;
  discount: string;
  final_price: string;
  deductions: StockDeduction[];
}> {
  const [bundle] = await db
    .select()
    .from(bundles)
    .where(and(eq(bundles.id, bundleId), eq(bundles.status, true)))
    .limit(1);

  if (!bundle) throw new NotFound("Bundle not found");

  const items = await db
    .select()
    .from(bundleItems)
    .where(eq(bundleItems.bundle_id, bundleId));

  const productIds = Array.from(new Set(items.map((item) => item.product_id)));
  const allValueIds = Array.from(
    new Set(items.flatMap((item) => parseValueIds(item.values_ids)))
  );

  const [productRows, variantRows, valueRows, taxRows] = await Promise.all([
    productIds.length > 0
      ? db
          .select({
            id: products.id,
            name: products.name,
            stock: products.stock,
            related_stock: products.related_stock,
          })
          .from(products)
          .where(inArray(products.id, productIds))
      : Promise.resolve([]),
    productIds.length > 0
      ? db
          .select({
            id: productValues.id,
            product_id: productValues.product_id,
            value_ids: productValues.value_ids,
            quantity: productValues.quantity,
          })
          .from(productValues)
          .where(inArray(productValues.product_id, productIds))
      : Promise.resolve([]),
    allValueIds.length > 0
      ? db
          .select({ id: values.id, name: values.name })
          .from(values)
          .where(inArray(values.id, allValueIds))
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
  const valueMap = new Map(valueRows.map((v) => [v.id, getLocalizedText(v.name, lang)]));

  const variantsByProduct = new Map<
    string,
    Array<{ id: string; value_ids: unknown; quantity: number }>
  >();
  for (const v of variantRows) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push({ id: v.id, value_ids: v.value_ids, quantity: v.quantity });
    variantsByProduct.set(v.product_id, list);
  }

  const deductions: StockDeduction[] = [];

  for (const item of items) {
    const product = productMap.get(item.product_id);
    if (!product) {
      throw new NotFound("One or more bundle products not found");
    }

    const itemValueIds = parseValueIds(item.values_ids);
    const valueNames = itemValueIds
      .map((vid) => valueMap.get(vid))
      .filter((n): n is string => Boolean(n));

    let matchedVariantId: string | null = null;
    let matchedVariantQty: number | null = null;

    if (itemValueIds.length > 0) {
      const variants = variantsByProduct.get(item.product_id) ?? [];
      const variant = variants.find((v) => areValueIdSetsEqual(v.value_ids, itemValueIds));
      if (!variant) {
        throw new NotFound("Product variant in bundle not found");
      }
      matchedVariantId = variant.id;
      matchedVariantQty = variant.quantity;
    }

    if (product.related_stock) {
      if (matchedVariantQty !== null) {
        if (quantity > matchedVariantQty) {
          throw buildInsufficientStockError({
            productName: product.name,
            valueNames,
            availableStock: matchedVariantQty,
            requestedQuantity: quantity,
            lang,
          });
        }
      }
      if (quantity > product.stock) {
        throw buildInsufficientStockError({
          productName: product.name,
          valueNames,
          availableStock: product.stock,
          requestedQuantity: quantity,
          lang,
        });
      }

      deductions.push({
        productId: product.id,
        variantId: matchedVariantId,
        quantity,
      });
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
    price: price.toFixed(2),
    tax: tax.toFixed(2),
    discount: "0.00",
    final_price: final_price.toFixed(2),
    deductions,
  };
}

/**
 * Applies stock deductions to products.stock and product_values.quantity.
 */
export async function applyStockDeductions(
  db: MySql2Database<typeof tenantSchema>,
  deductions: StockDeduction[]
): Promise<void> {
  for (const d of deductions) {
    await db
      .update(products)
      .set({ stock: sql`GREATEST(0, ${products.stock} - ${d.quantity})` })
      .where(eq(products.id, d.productId));

    if (d.variantId) {
      await db
        .update(productValues)
        .set({ quantity: sql`GREATEST(0, ${productValues.quantity} - ${d.quantity})` })
        .where(eq(productValues.id, d.variantId));
    }
  }
}

/**
 * Restores previously deducted stock for existing order items (products & bundles)
 * when a pending order is edited.
 */
export async function restoreStockForOrderItems(
  db: MySql2Database<typeof tenantSchema>,
  items: Array<{
    product_id: string | null;
    bundle_id: string | null;
    value_ids: unknown;
    quantity: number;
  }>
): Promise<void> {
  if (items.length === 0) return;

  const bundleIds = Array.from(
    new Set(items.map((i) => i.bundle_id).filter((id): id is string => Boolean(id)))
  );
  const bundleItemsRows =
    bundleIds.length > 0
      ? await db
          .select({
            bundle_id: bundleItems.bundle_id,
            product_id: bundleItems.product_id,
            values_ids: bundleItems.values_ids,
          })
          .from(bundleItems)
          .where(inArray(bundleItems.bundle_id, bundleIds))
      : [];

  const bundleItemsByBundle = new Map<
    string,
    Array<{ product_id: string; values_ids: unknown }>
  >();
  for (const bi of bundleItemsRows) {
    const list = bundleItemsByBundle.get(bi.bundle_id) ?? [];
    list.push({ product_id: bi.product_id, values_ids: bi.values_ids });
    bundleItemsByBundle.set(bi.bundle_id, list);
  }

  const allProductIds = Array.from(
    new Set([
      ...items.map((i) => i.product_id).filter((id): id is string => Boolean(id)),
      ...bundleItemsRows.map((bi) => bi.product_id),
    ])
  );

  if (allProductIds.length === 0) return;

  const [productRows, variantRows] = await Promise.all([
    db
      .select({ id: products.id, related_stock: products.related_stock })
      .from(products)
      .where(inArray(products.id, allProductIds)),
    db
      .select({
        id: productValues.id,
        product_id: productValues.product_id,
        value_ids: productValues.value_ids,
      })
      .from(productValues)
      .where(inArray(productValues.product_id, allProductIds)),
  ]);

  const relatedStockMap = new Map(productRows.map((p) => [p.id, p.related_stock]));
  const variantsByProduct = new Map<string, Array<{ id: string; value_ids: unknown }>>();
  for (const v of variantRows) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push({ id: v.id, value_ids: v.value_ids });
    variantsByProduct.set(v.product_id, list);
  }

  const restoreOne = async (productId: string, rawValueIds: unknown, qty: number) => {
    if (qty <= 0 || !relatedStockMap.get(productId)) return;

    await db
      .update(products)
      .set({ stock: sql`${products.stock} + ${qty}` })
      .where(eq(products.id, productId));

    const parsedValueIds = parseValueIds(rawValueIds);
    if (parsedValueIds.length > 0) {
      const variants = variantsByProduct.get(productId) ?? [];
      const variant = variants.find((v) => areValueIdSetsEqual(v.value_ids, parsedValueIds));
      if (variant) {
        await db
          .update(productValues)
          .set({ quantity: sql`${productValues.quantity} + ${qty}` })
          .where(eq(productValues.id, variant.id));
      }
    }
  };

  for (const item of items) {
    const qty = Number(item.quantity) || 0;
    if (qty <= 0) continue;

    if (item.product_id) {
      await restoreOne(item.product_id, item.value_ids, qty);
    } else if (item.bundle_id) {
      for (const bi of bundleItemsByBundle.get(item.bundle_id) ?? []) {
        await restoreOne(bi.product_id, bi.values_ids, qty);
      }
    }
  }
}

/**
 * Validates that aggregated stock deductions across all items in an order
 * (including duplicate lines or bundle + standalone overlaps) do not exceed available stock.
 */
export async function assertAggregatedStock(
  db: MySql2Database<typeof tenantSchema>,
  deductions: StockDeduction[],
  lang?: string
): Promise<void> {
  if (deductions.length === 0) return;

  const productQtyMap = new Map<string, number>();
  const variantQtyMap = new Map<string, { productId: string; quantity: number }>();

  for (const d of deductions) {
    productQtyMap.set(d.productId, (productQtyMap.get(d.productId) || 0) + d.quantity);
    if (d.variantId) {
      const prev = variantQtyMap.get(d.variantId);
      variantQtyMap.set(d.variantId, {
        productId: d.productId,
        quantity: (prev?.quantity || 0) + d.quantity,
      });
    }
  }

  const productIds = Array.from(productQtyMap.keys());
  const variantIds = Array.from(variantQtyMap.keys());

  const [productRows, variantRows] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        stock: products.stock,
        related_stock: products.related_stock,
      })
      .from(products)
      .where(inArray(products.id, productIds)),
    variantIds.length > 0
      ? db
          .select({
            id: productValues.id,
            value_ids: productValues.value_ids,
            quantity: productValues.quantity,
          })
          .from(productValues)
          .where(inArray(productValues.id, variantIds))
      : Promise.resolve([]),
  ]);

  const productMap = new Map(productRows.map((p) => [p.id, p]));
  const variantMap = new Map(variantRows.map((v) => [v.id, v]));

  for (const [productId, totalQty] of productQtyMap.entries()) {
    const product = productMap.get(productId);
    if (!product) throw new NotFound("Product not found");
    assertProductStock({
      productName: product.name,
      productStock: product.stock,
      relatedStock: product.related_stock,
      requestedQuantity: totalQty,
      lang,
    });
  }

  for (const [variantId, info] of variantQtyMap.entries()) {
    const product = productMap.get(info.productId);
    const variant = variantMap.get(variantId);
    if (!product || !variant) throw new NotFound("Product variant not found");
    const valueNames = await getLocalizedValueNames(db, parseValueIds(variant.value_ids), lang);
    assertProductStock({
      productName: product.name,
      productStock: product.stock,
      relatedStock: product.related_stock,
      requestedQuantity: info.quantity,
      variantQuantity: variant.quantity,
      valueNames,
      lang,
    });
  }
}
