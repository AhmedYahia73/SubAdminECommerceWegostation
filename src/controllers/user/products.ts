import { Request, Response } from "express";
import { and, eq, gte, inArray, isNotNull, lte, or, sql, SQL } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../../models/schema";
import {
  products,
  discounts,
  flashDiscounts,
  productAttributes,
  attributes,
  values,
} from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, extractLang } from "../../utils/localization";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import {
  calculateProductPricing,
  findMatchingVariant,
  loadPricingMapsForProducts,
} from "../../utils/pricing";

type ProductCardRow = {
  id: string;
  name: { [key: string]: string };
  image: string;
  price: string;
  tax_id: string | null;
  discount_id: string | null;
  flash_discount_id: string | null;
};

async function formatProductCards(
  db: MySql2Database<typeof tenantSchema>,
  rows: ProductCardRow[],
  lang?: string,
  now: Date = new Date()
) {
  const { taxMap, discountMap, flashDiscountMap } = await loadPricingMapsForProducts(db, rows);

  return rows.map((p) => {
    const pricing = calculateProductPricing(
      p.price,
      p.tax_id ? taxMap.get(p.tax_id) : null,
      p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null,
      p.discount_id ? discountMap.get(p.discount_id) : null,
      now
    );

    return {
      id: p.id,
      name: getLocalizedText(p.name, lang),
      image: p.image,
      ...pricing,
    };
  });
}

// 1. Products (optionally filtered by category_id, paginated)
export async function getUserProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const categoryId = req.query.category_id as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);

  const conditions: SQL[] = [eq(products.published, true)];
  if (categoryId) {
    conditions.push(
      or(eq(products.category_id, categoryId), eq(products.sub_category_id, categoryId))!
    );
  }
  const whereClause = and(...conditions);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(products)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      image: products.image,
      price: products.price,
      tax_id: products.tax_id,
      discount_id: products.discount_id,
      flash_discount_id: products.flash_discount_id,
    })
    .from(products)
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  const formatted = await formatProductCards(db, rows, lang);

  return SuccessResponse(
    res,
    {
      products: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Products with active discount (discount_id IS NOT NULL and discount.status = true, paginated)
export async function getUserDiscountedProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);

  const whereClause = and(
    eq(products.published, true),
    isNotNull(products.discount_id),
    eq(discounts.status, true)
  );

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(products)
    .innerJoin(discounts, eq(products.discount_id, discounts.id))
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      image: products.image,
      price: products.price,
      tax_id: products.tax_id,
      discount_id: products.discount_id,
      flash_discount_id: products.flash_discount_id,
    })
    .from(products)
    .innerJoin(discounts, eq(products.discount_id, discounts.id))
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  const formatted = await formatProductCards(db, rows, lang);

  return SuccessResponse(
    res,
    {
      products: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 3. Products with active flash discount (flash_discount_id IS NOT NULL, status = true, now between start_date & end_date, paginated)
export async function getUserFlashDiscountProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);
  const now = new Date();

  const whereClause = and(
    eq(products.published, true),
    isNotNull(products.flash_discount_id),
    eq(flashDiscounts.status, true),
    lte(flashDiscounts.start_date, now),
    gte(flashDiscounts.end_date, now)
  );

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(products)
    .innerJoin(flashDiscounts, eq(products.flash_discount_id, flashDiscounts.id))
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      image: products.image,
      price: products.price,
      tax_id: products.tax_id,
      discount_id: products.discount_id,
      flash_discount_id: products.flash_discount_id,
    })
    .from(products)
    .innerJoin(flashDiscounts, eq(products.flash_discount_id, flashDiscounts.id))
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  const formatted = await formatProductCards(db, rows, lang, now);

  return SuccessResponse(
    res,
    {
      products: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 4. Product Details by ID with joined productAttributes -> attributes (id, name) -> values (id, name) & pricing
export async function getUserProductById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = extractLang(req);

  const [p] = await db
    .select({
      id: products.id,
      name: products.name,
      image: products.image,
      price: products.price,
      gallery: products.gallery,
      tax_id: products.tax_id,
      discount_id: products.discount_id,
      flash_discount_id: products.flash_discount_id,
    })
    .from(products)
    .where(and(eq(products.id, id), eq(products.published, true)))
    .limit(1);

  if (!p) throw new NotFound("Product not found");

  const { taxMap, discountMap, flashDiscountMap } = await loadPricingMapsForProducts(db, [p]);
  const pricing = calculateProductPricing(
    p.price,
    p.tax_id ? taxMap.get(p.tax_id) : null,
    p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null,
    p.discount_id ? discountMap.get(p.discount_id) : null
  );

  // Join productAttributes -> attributes -> values
  const joinedRows = await db
    .select({
      attribute_id: attributes.id,
      attribute_name: attributes.name,
      value_id: values.id,
      value_name: values.name,
    })
    .from(productAttributes)
    .innerJoin(attributes, eq(productAttributes.attribute_id, attributes.id))
    .leftJoin(values, eq(values.attribute_id, attributes.id))
    .where(eq(productAttributes.product_id, id));

  const attrMap = new Map<
    string,
    { id: string; name: string; values: Array<{ id: string; name: string }> }
  >();

  for (const row of joinedRows) {
    if (!attrMap.has(row.attribute_id)) {
      attrMap.set(row.attribute_id, {
        id: row.attribute_id,
        name: getLocalizedText(row.attribute_name, lang),
        values: [],
      });
    }
    if (row.value_id) {
      attrMap.get(row.attribute_id)!.values.push({
        id: row.value_id,
        name: getLocalizedText(row.value_name, lang),
      });
    }
  }

  return SuccessResponse(
    res,
    {
      product: {
        id: p.id,
        name: getLocalizedText(p.name, lang),
        image: p.image,
        gallery: p.gallery || [],
        ...pricing,
        attributes: Array.from(attrMap.values()),
      },
    },
    200
  );
}

// 5. Get Product Variant (productValues) by product_id & value_ids array with values & pricing
export async function getUserProductVariant(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { product_id, value_ids } = req.body as { product_id: string; value_ids: string[] };

  const [p] = await db
    .select({
      id: products.id,
      tax_id: products.tax_id,
      discount_id: products.discount_id,
      flash_discount_id: products.flash_discount_id,
    })
    .from(products)
    .where(and(eq(products.id, product_id), eq(products.published, true)))
    .limit(1);

  if (!p) throw new NotFound("Product not found");

  const variant = await findMatchingVariant(db, product_id, value_ids);
  if (!variant) throw new NotFound("Product variant not found");

  const { taxMap, discountMap, flashDiscountMap } = await loadPricingMapsForProducts(db, [p]);
  const pricing = calculateProductPricing(
    variant.price,
    p.tax_id ? taxMap.get(p.tax_id) : null,
    p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null,
    p.discount_id ? discountMap.get(p.discount_id) : null
  );

  const variantValueIds = Array.isArray(variant.value_ids) ? variant.value_ids : [];
  const valueRows =
    variantValueIds.length > 0
      ? await db
          .select({ id: values.id, name: values.name })
          .from(values)
          .where(inArray(values.id, variantValueIds))
      : [];

  return SuccessResponse(
    res,
    {
      variant: {
        id: variant.id,
        quantity: variant.quantity,
        image: variant.image,
        ...pricing,
        values: valueRows.map((v) => ({
          id: v.id,
          name: getLocalizedText(v.name, lang),
        })),
      },
    },
    200
  );
}
