import { Request, Response } from "express";
import { and, eq, inArray } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../../models/schema";
import {
  bundles,
  bundleItems,
  products,
  productValues,
  taxes,
  values,
  attributes,
} from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { buildJsonSearchCondition, extractSearchTerm } from "../../utils/search";
import {
  areValueIdSetsEqual,
  calculateProductPricing,
  parseValueIds,
  PricingRule,
} from "../../utils/pricing";

interface BundleAttributeGroup {
  id: string;
  name: string;
  values: Array<{ id: string; name: string }>;
}

interface FormattedBundleItem {
  product: { id: string; name: string };
  attributes: BundleAttributeGroup[];
}

interface FormattedUserBundle {
  id: string;
  name: string;
  description: string;
  image: string;
  gallery?: string[];
  price: number;
  tax_val: number;
  final_price: number;
  bundle_items: FormattedBundleItem[];
}

async function loadAndFormatBundles(
  db: MySql2Database<typeof tenantSchema>,
  bundleRows: Array<typeof bundles.$inferSelect>,
  lang: string | undefined,
  includeGallery: boolean
): Promise<FormattedUserBundle[]> {
  if (bundleRows.length === 0) return [];

  const bundleIds = bundleRows.map((b) => b.id);
  const taxIds = Array.from(
    new Set(bundleRows.map((b) => b.tax_id).filter((id): id is string => Boolean(id)))
  );

  const [allItems, taxRows] = await Promise.all([
    db.select().from(bundleItems).where(inArray(bundleItems.bundle_id, bundleIds)),
    taxIds.length > 0
      ? db
          .select({ id: taxes.id, type: taxes.type, amount: taxes.amount, status: taxes.status })
          .from(taxes)
          .where(and(inArray(taxes.id, taxIds), eq(taxes.status, true)))
      : Promise.resolve([]),
  ]);

  const taxMap = new Map<string, PricingRule>(
    taxRows.map((t) => [t.id, { type: t.type, amount: t.amount, status: t.status }])
  );

  const productIds = Array.from(new Set(allItems.map((item) => item.product_id)));
  const allValueIds = Array.from(
    new Set(allItems.flatMap((item) => parseValueIds(item.values_ids)))
  );

  const [productRows, variantRows, valueRows] = await Promise.all([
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
            product_id: productValues.product_id,
            value_ids: productValues.value_ids,
            quantity: productValues.quantity,
          })
          .from(productValues)
          .where(inArray(productValues.product_id, productIds))
      : Promise.resolve([]),
    allValueIds.length > 0
      ? db
          .select({
            value_id: values.id,
            value_name: values.name,
            attribute_id: attributes.id,
            attribute_name: attributes.name,
          })
          .from(values)
          .innerJoin(attributes, eq(values.attribute_id, attributes.id))
          .where(inArray(values.id, allValueIds))
      : Promise.resolve([]),
  ]);

  const productMap = new Map(
    productRows.map((p) => [
      p.id,
      {
        id: p.id,
        name: getLocalizedText(p.name, lang),
        stock: p.stock,
        related_stock: p.related_stock,
      },
    ])
  );

  const variantsByProduct = new Map<string, Array<{ value_ids: unknown; quantity: number }>>();
  for (const v of variantRows) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push({ value_ids: v.value_ids, quantity: v.quantity });
    variantsByProduct.set(v.product_id, list);
  }

  const valueInfoMap = new Map(
    valueRows.map((r) => [
      r.value_id,
      {
        id: r.value_id,
        name: getLocalizedText(r.value_name, lang),
        attribute_id: r.attribute_id,
        attribute_name: getLocalizedText(r.attribute_name, lang),
      },
    ])
  );

  const itemsByBundle = new Map<string, Array<typeof bundleItems.$inferSelect>>();
  for (const item of allItems) {
    const list = itemsByBundle.get(item.bundle_id) ?? [];
    list.push(item);
    itemsByBundle.set(item.bundle_id, list);
  }

  const result: FormattedUserBundle[] = [];

  for (const b of bundleRows) {
    const items = itemsByBundle.get(b.id) ?? [];
    let allItemsInStock = true;
    const formattedItems: FormattedBundleItem[] = [];

    for (const item of items) {
      const productInfo = productMap.get(item.product_id);
      if (!productInfo) {
        allItemsInStock = false;
        break;
      }

      const itemValueIds = parseValueIds(item.values_ids);
      if (productInfo.related_stock) {
        if (productInfo.stock <= 0) {
          allItemsInStock = false;
          break;
        }
        if (itemValueIds.length > 0) {
          const productVariants = variantsByProduct.get(item.product_id) ?? [];
          const matchingVariant = productVariants.find((v) =>
            areValueIdSetsEqual(v.value_ids, itemValueIds)
          );
          if (!matchingVariant || matchingVariant.quantity <= 0) {
            allItemsInStock = false;
            break;
          }
        }
      }

      const attrMap = new Map<string, BundleAttributeGroup>();
      for (const vid of itemValueIds) {
        const info = valueInfoMap.get(vid);
        if (!info) continue;
        if (!attrMap.has(info.attribute_id)) {
          attrMap.set(info.attribute_id, {
            id: info.attribute_id,
            name: info.attribute_name,
            values: [],
          });
        }
        attrMap.get(info.attribute_id)!.values.push({
          id: info.id,
          name: info.name,
        });
      }

      formattedItems.push({
        product: { id: productInfo.id, name: productInfo.name },
        attributes: Array.from(attrMap.values()),
      });
    }

    if (!allItemsInStock) continue;

    const taxRule = b.tax_id ? taxMap.get(b.tax_id) ?? null : null;
    const pricing = calculateProductPricing(b.price, taxRule, null, null);
    const galleryRaw = includeGallery ? parseJsonIfNeeded(b.gallery) : undefined;

    result.push({
      id: b.id,
      name: getLocalizedText(b.name, lang),
      description: getLocalizedText(b.description, lang),
      image: b.image,
      ...(includeGallery ? { gallery: Array.isArray(galleryRaw) ? galleryRaw : [] } : {}),
      price: pricing.price,
      tax_val: pricing.tax,
      final_price: pricing.final_price,
      bundle_items: formattedItems,
    });
  }

  return result;
}

// 1. Get All Active In-Stock Bundles (Paginated, without auth)
export async function getUserBundles(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const search = extractSearchTerm(req);
  const { page, limit, offset } = getPaginationParams(req);

  const searchCondition = buildJsonSearchCondition([bundles.name, bundles.description], search);
  const whereClause = searchCondition
    ? and(eq(bundles.status, true), searchCondition)
    : eq(bundles.status, true);

  const activeBundles = await db.select().from(bundles).where(whereClause);
  const eligible = await loadAndFormatBundles(db, activeBundles, lang, false);

  const total = eligible.length;
  const paginated = eligible.slice(offset, offset + limit);

  return SuccessResponse(
    res,
    {
      bundles: paginated,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Get Active In-Stock Bundle By ID (without auth)
export async function getUserBundleById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = extractLang(req);

  const [bundleRow] = await db
    .select()
    .from(bundles)
    .where(and(eq(bundles.id, id), eq(bundles.status, true)))
    .limit(1);

  if (!bundleRow) throw new NotFound("Bundle not found");

  const formatted = await loadAndFormatBundles(db, [bundleRow], lang, true);
  if (formatted.length === 0) throw new NotFound("Bundle not found");

  return SuccessResponse(res, { bundle: formatted[0] }, 200);
}
