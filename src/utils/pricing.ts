import { MySql2Database } from "drizzle-orm/mysql2";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import * as tenantSchema from "../models/schema";
import { taxes, discounts, flashDiscounts, productValues, productPriceTiers } from "../models/schema";
import { getLocalizedText, parseJsonIfNeeded } from "./localization";
import { BadRequest } from "../Errors";

export interface PricingRule {
  type: "percentage" | "value";
  amount: string | number;
  status: boolean;
}

export interface FlashPricingRule extends PricingRule {
  start_date: Date | string;
  end_date: Date | string;
}

export interface CalculatedPricing {
  price: number;
  tax: number;
  discount: number;
  final_price: number;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function applyAmountRule(base: number, rule: PricingRule): number {
  const amount = Number(rule.amount) || 0;
  if (rule.type === "percentage") {
    return base * (amount / 100);
  }
  if (rule.type === "value") {
    return amount;
  }
  return 0;
}

export function isFlashDiscountActive(
  flashDiscount: FlashPricingRule | null | undefined,
  now: Date = new Date()
): boolean {
  if (!flashDiscount || !flashDiscount.status) return false;
  const start = new Date(flashDiscount.start_date);
  const end = new Date(flashDiscount.end_date);
  return now >= start && now <= end;
}

/**
 * Calculates product pricing:
 * 1. tax on base price (percentage of price, or fixed value)
 * 2. discount on (price + tax): active flashDiscount (now between start_date & end_date) takes priority over discount
 * 3. final_price = price + tax - discount
 */
export function calculateProductPricing(
  basePriceInput: string | number | null | undefined,
  taxRule: PricingRule | null | undefined,
  flashDiscountRule: FlashPricingRule | null | undefined,
  discountRule: PricingRule | null | undefined,
  now: Date = new Date()
): CalculatedPricing {
  const price = round2(Number(basePriceInput) || 0);

  const taxRaw = taxRule && taxRule.status ? applyAmountRule(price, taxRule) : 0;
  const tax = round2(taxRaw);

  const priceWithTax = price + tax;

  let discountRaw = 0;
  if (isFlashDiscountActive(flashDiscountRule, now)) {
    discountRaw = applyAmountRule(priceWithTax, flashDiscountRule!);
  } else if (discountRule && discountRule.status) {
    discountRaw = applyAmountRule(priceWithTax, discountRule);
  }
  const discount = round2(discountRaw);

  const final_price = Math.max(0, round2(price + tax - discount));

  return {
    price,
    tax,
    discount,
    final_price,
  };
}

/**
 * Safely parses a JSON or array value_ids field into a clean string[] preserving order.
 */
export function parseValueIds(valueIds: unknown): string[] {
  const parsed = parseJsonIfNeeded(valueIds);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((id) => String(id).trim()).filter(Boolean);
}

/**
 * Normalizes an array of value IDs for order-independent set comparison.
 */
export function normalizeValueIds(valueIds: unknown): string[] {
  return Array.from(new Set(parseValueIds(valueIds))).sort();
}

export function areValueIdSetsEqual(a: unknown, b: unknown): boolean {
  const normA = normalizeValueIds(a);
  const normB = normalizeValueIds(b);
  if (normA.length !== normB.length) return false;
  return normA.every((val, idx) => val === normB[idx]);
}

/**
 * Loads tax, discount, and flashDiscount lookup maps for a set of products.
 */
export async function loadPricingMapsForProducts(
  db: MySql2Database<typeof tenantSchema>,
  productRows: Array<{
    tax_id: string | null;
    discount_id: string | null;
    flash_discount_id: string | null;
  }>
) {
  const taxIds = Array.from(
    new Set(productRows.map((p) => p.tax_id).filter((id): id is string => Boolean(id)))
  );
  const discountIds = Array.from(
    new Set(productRows.map((p) => p.discount_id).filter((id): id is string => Boolean(id)))
  );
  const flashDiscountIds = Array.from(
    new Set(productRows.map((p) => p.flash_discount_id).filter((id): id is string => Boolean(id)))
  );

  const [taxRows, discountRows, flashDiscountRows] = await Promise.all([
    taxIds.length > 0 ? db.select().from(taxes).where(inArray(taxes.id, taxIds)) : Promise.resolve([]),
    discountIds.length > 0
      ? db.select().from(discounts).where(inArray(discounts.id, discountIds))
      : Promise.resolve([]),
    flashDiscountIds.length > 0
      ? db.select().from(flashDiscounts).where(inArray(flashDiscounts.id, flashDiscountIds))
      : Promise.resolve([]),
  ]);

  return {
    taxMap: new Map(taxRows.map((t) => [t.id, t])),
    discountMap: new Map(discountRows.map((d) => [d.id, d])),
    flashDiscountMap: new Map(flashDiscountRows.map((fd) => [fd.id, fd])),
  };
}

/**
 * Finds the matching variant in product_values for a given product_id and value_ids array.
 */
export async function findMatchingVariant(
  db: MySql2Database<typeof tenantSchema>,
  productId: string,
  valueIds: string[]
) {
  const variants = await db
    .select()
    .from(productValues)
    .where(eq(productValues.product_id, productId));

  return variants.find((v) => areValueIdSetsEqual(v.value_ids, valueIds)) || null;
}

export interface PriceTier {
  quantity: number;
  price: string | number;
}

/**
 * Loads price tiers for either a specific variant (productValueId != null)
 * or the base product (productValueId == null), ordered by quantity ascending.
 */
export async function loadApplicablePriceTiers(
  db: MySql2Database<typeof tenantSchema>,
  productId: string,
  productValueId: string | null
): Promise<PriceTier[]> {
  return db
    .select({
      quantity: productPriceTiers.quantity,
      price: productPriceTiers.price,
    })
    .from(productPriceTiers)
    .where(
      productValueId
        ? and(
            eq(productPriceTiers.product_id, productId),
            eq(productPriceTiers.product_value_id, productValueId)
          )
        : and(
            eq(productPriceTiers.product_id, productId),
            isNull(productPriceTiers.product_value_id)
          )
    )
    .orderBy(asc(productPriceTiers.quantity));
}

/**
 * Computes total base price for a requested quantity using largest-tier-first
 * greedy pack matching, falling back to unitBasePrice for any remainder.
 * Example: tiers [{quantity: 3, price: 200}, {quantity: 5, price: 300}], unit = 80:
 *   qty 3 => 200, qty 4 => 200 + 80 = 280, qty 5 => 300, qty 6 => 300 + 80 = 380.
 */
export function resolveTieredTotalBasePrice(
  unitBasePriceInput: string | number | null | undefined,
  requestedQuantity: number,
  tiers: PriceTier[]
): number {
  const unitPrice = Number(unitBasePriceInput) || 0;
  let remaining = Math.max(0, Math.floor(requestedQuantity));
  if (remaining === 0) return 0;

  const sortedTiers = [...tiers]
    .filter((t) => Number(t.quantity) > 0)
    .sort((a, b) => Number(b.quantity) - Number(a.quantity));

  let total = 0;
  for (const tier of sortedTiers) {
    const tierQty = Number(tier.quantity);
    const tierPrice = Number(tier.price) || 0;
    if (remaining >= tierQty) {
      const count = Math.floor(remaining / tierQty);
      total += count * tierPrice;
      remaining -= count * tierQty;
    }
  }

  if (remaining > 0) {
    total += remaining * unitPrice;
  }

  return round2(total);
}

/**
 * Validates that requested quantity does not exceed available stock when related_stock is enabled.
 */
export function assertProductStock(params: {
  productName: unknown;
  productStock: number;
  relatedStock: boolean;
  requestedQuantity: number;
  variantQuantity?: number | null;
  valueNames?: string[];
  lang?: string;
}) {
  if (!params.relatedStock) return;

  const localizedName = getLocalizedText(params.productName, params.lang) || "Product";
  const hasVariant = params.variantQuantity !== undefined && params.variantQuantity !== null;
  const availableStock = hasVariant ? params.variantQuantity! : params.productStock;
  const valuesLabel =
    params.valueNames && params.valueNames.length > 0
      ? ` (${params.valueNames.join(", ")})`
      : "";

  if (params.requestedQuantity > availableStock) {
    throw new BadRequest(
      `Insufficient stock for "${localizedName}"${valuesLabel}. Available: ${availableStock}, Requested: ${params.requestedQuantity}`
    );
  }
}
