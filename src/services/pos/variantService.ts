import { inArray, eq } from "drizzle-orm";
import type { Request } from "express";
import { attributes, productValues, values } from "../../models/schema";
import { BadRequest } from "../../Errors";
import { extractLocalizedName, toNum } from "./helpers";

export interface ResolvedAttributeChoice {
  id: string;
  name: string;
  nameAr: string;
  value: {
    id: string;
    name: string;
    nameAr: string;
  };
}

export interface ResolvedProductVariant {
  productValueId: string;
  productId: string;
  sku: string | null;
  scanCode: string | null;
  price: number;
  image: string | null;
  attributes: ResolvedAttributeChoice[];
}

function parseValueIds(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Resolves `product_values` rows for the given product IDs into unified attribute-value choices.
 */
export async function resolveVariantsByProductIds(
  db: Request["db"],
  productIds: string[]
): Promise<{
  byProductId: Map<string, ResolvedProductVariant[]>;
  byVariantId: Map<string, ResolvedProductVariant>;
}> {
  const byProductId = new Map<string, ResolvedProductVariant[]>();
  const byVariantId = new Map<string, ResolvedProductVariant>();
  if (productIds.length === 0) return { byProductId, byVariantId };

  const pvRows = await db
    .select()
    .from(productValues)
    .where(inArray(productValues.product_id, productIds));

  if (pvRows.length === 0) return { byProductId, byVariantId };

  const allValueIds = Array.from(new Set(pvRows.flatMap((pv) => parseValueIds(pv.value_ids))));
  const valMap = new Map<string, typeof values.$inferSelect>();
  const attrMap = new Map<string, typeof attributes.$inferSelect>();

  if (allValueIds.length > 0) {
    const valRows = await db.select().from(values).where(inArray(values.id, allValueIds));
    for (const v of valRows) valMap.set(v.id, v);

    const attrIds = Array.from(new Set(valRows.map((v) => v.attribute_id)));
    if (attrIds.length > 0) {
      const attrRows = await db.select().from(attributes).where(inArray(attributes.id, attrIds));
      for (const a of attrRows) attrMap.set(a.id, a);
    }
  }

  for (const pv of pvRows) {
    const valueIds = parseValueIds(pv.value_ids);
    const resolvedAttrs: ResolvedAttributeChoice[] = [];
    for (const vid of valueIds) {
      const valRow = valMap.get(vid);
      if (!valRow) continue;
      const attrRow = attrMap.get(valRow.attribute_id);
      if (!attrRow) continue;
      const attrName = extractLocalizedName(attrRow.name);
      const valName = extractLocalizedName(valRow.name);
      resolvedAttrs.push({
        id: attrRow.id,
        name: attrName.name,
        nameAr: attrName.nameAr,
        value: {
          id: valRow.id,
          name: valName.name,
          nameAr: valName.nameAr,
        },
      });
    }

    const variant: ResolvedProductVariant = {
      productValueId: pv.id,
      productId: pv.product_id,
      sku: pv.sku ?? null,
      scanCode: pv.scan_code ?? null,
      price: toNum(pv.price, 0),
      image: pv.image ?? null,
      attributes: resolvedAttrs,
    };

    byVariantId.set(pv.id, variant);
    const list = byProductId.get(pv.product_id) ?? [];
    list.push(variant);
    byProductId.set(pv.product_id, list);
  }

  return { byProductId, byVariantId };
}

/**
 * Validates that `productValueId` matches whether the product has variations in `product_values`.
 */
export async function validateProductVariant(
  db: Request["db"],
  productId: string,
  productValueId: string | null | undefined
): Promise<string | null> {
  const pvRows = await db
    .select({ id: productValues.id })
    .from(productValues)
    .where(eq(productValues.product_id, productId));

  const normalizedId = productValueId && productValueId.trim() ? productValueId.trim() : null;

  if (pvRows.length > 0) {
    if (!normalizedId) {
      throw new BadRequest("productValueId is required for products with variations");
    }
    if (!pvRows.some((r) => r.id === normalizedId)) {
      throw new BadRequest("productValueId does not belong to this product");
    }
    return normalizedId;
  }

  if (normalizedId) {
    throw new BadRequest("productValueId must be null for products without variations");
  }
  return null;
}
