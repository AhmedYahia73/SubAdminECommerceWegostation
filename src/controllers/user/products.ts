import { Request, Response } from "express";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, or, sql, SQL } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../../models/schema";
import {
  products,
  productValues,
  productPriceTiers,
  categories,
  brands,
  discounts,
  flashDiscounts,
  taxes,
  customLabels,
  warranties,
  productAttributes,
  attributes,
  values,
  settings,
  customerReviews,
  orders,
  orderItems,
} from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, extractLang, parseJsonIfNeeded } from "../../utils/localization";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import {
  buildJsonSearchCondition,
  buildTextSearchCondition,
  extractSearchTerm,
} from "../../utils/search";

function buildProductSearchCondition(search: string, extraColumns: { json?: any[]; text?: any[] } = {}): SQL | undefined {
  if (!search) return undefined;
  const jsonCond = buildJsonSearchCondition(
    [products.name, products.description, ...(extraColumns.json ?? [])],
    search
  );
  const textCond = buildTextSearchCondition(
    [products.code, products.scan_code, ...(extraColumns.text ?? [])],
    search
  );
  return or(jsonCond, textCond);
}
import {
  calculateProductPricing,
  findMatchingVariant,
  loadApplicablePriceTiers,
  loadPricingMapsForProducts,
  parseValueIds,
} from "../../utils/pricing";
import { resolveProductSizeChartId } from "../../services/sizeChartService";

type StockStatus = "show" | "hide" | "specific";

function resolveVisibleStock(
  stock: number,
  stockStatus: StockStatus,
  specificStock: number | null
): number | undefined {
  if (stockStatus === "hide") return undefined;
  if (stockStatus === "specific") {
    return specificStock !== null && specificStock <= stock ? specificStock : stock;
  }
  return stock;
}

type ProductCardRow = {
  id: string;
  name: { [key: string]: string };
  image: string;
  price: string;
  stock: number;
  stock_status: StockStatus;
  specific_stock: number | null;
  tax_id: string | null;
  discount_id: string | null;
  flash_discount_id: string | null;
  custom_label_id: string | null;
};

async function loadCustomLabelsMap(
  db: MySql2Database<typeof tenantSchema>,
  rows: Array<{ custom_label_id: string | null }>
): Promise<Map<string, { [key: string]: string }>> {
  const customLabelIds = Array.from(
    new Set(rows.map((r) => r.custom_label_id).filter((id): id is string => Boolean(id)))
  );
  if (customLabelIds.length === 0) return new Map();

  const labelRows = await db
    .select({ id: customLabels.id, name: customLabels.name })
    .from(customLabels)
    .where(inArray(customLabels.id, customLabelIds));

  return new Map(labelRows.map((l) => [l.id, l.name]));
}

async function isReviewActive(db: MySql2Database<typeof tenantSchema>): Promise<boolean> {
  const [settingRow] = await db
    .select({ review_active: settings.review_active })
    .from(settings)
    .limit(1);
  return Boolean(settingRow?.review_active);
}

async function loadProductRatingsMap(
  db: MySql2Database<typeof tenantSchema>,
  productIds: string[]
): Promise<Map<string, number>> {
  const ratingMap = new Map<string, number>();
  if (productIds.length === 0) return ratingMap;

  const ratingRows = await db
    .select({
      product_id: customerReviews.product_id,
      total_rate: sql<string>`COALESCE(SUM(${customerReviews.rate}), 0)`,
      review_count: sql<number>`COUNT(${customerReviews.id})`,
    })
    .from(customerReviews)
    .where(inArray(customerReviews.product_id, productIds))
    .groupBy(customerReviews.product_id);

  for (const row of ratingRows) {
    const count = Number(row.review_count || 0);
    const sum = Number(row.total_rate || 0);
    ratingMap.set(row.product_id, count > 0 ? Number((sum / count).toFixed(2)) : 0);
  }

  return ratingMap;
}

async function hasCustomerReviewedProduct(
  db: MySql2Database<typeof tenantSchema>,
  customerId: string,
  productId: string
): Promise<boolean> {
  const [existing] = await db
    .select({ id: customerReviews.id })
    .from(customerReviews)
    .where(
      and(eq(customerReviews.product_id, productId), eq(customerReviews.customer_id, customerId))
    )
    .limit(1);
  return Boolean(existing);
}

async function hasDeliveredOrderWithProduct(
  db: MySql2Database<typeof tenantSchema>,
  customerId: string,
  productId: string
): Promise<boolean> {
  const [deliveredOrder] = await db
    .select({ id: orders.id })
    .from(orders)
    .innerJoin(orderItems, eq(orderItems.order_id, orders.id))
    .where(
      and(
        eq(orders.customer_id, customerId),
        eq(orders.status, "delivered"),
        eq(orderItems.product_id, productId)
      )
    )
    .limit(1);
  return Boolean(deliveredOrder);
}

async function formatProductCards(
  db: MySql2Database<typeof tenantSchema>,
  rows: ProductCardRow[],
  lang?: string,
  now: Date = new Date()
) {
  const [{ taxMap, discountMap, flashDiscountMap }, reviewActive, customLabelMap] = await Promise.all([
    loadPricingMapsForProducts(db, rows),
    isReviewActive(db),
    loadCustomLabelsMap(db, rows),
  ]);

  const ratingMap = reviewActive
    ? await loadProductRatingsMap(
        db,
        rows.map((r) => r.id)
      )
    : null;

  return rows.map((p) => {
    const pricing = calculateProductPricing(
      p.price,
      p.tax_id ? taxMap.get(p.tax_id) : null,
      p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null,
      p.discount_id ? discountMap.get(p.discount_id) : null,
      now
    );
    const visibleStock = resolveVisibleStock(p.stock, p.stock_status, p.specific_stock);

    return {
      id: p.id,
      name: getLocalizedText(p.name, lang),
      image: p.image,
      custom_label:
        p.custom_label_id && customLabelMap.has(p.custom_label_id)
          ? getLocalizedText(customLabelMap.get(p.custom_label_id), lang)
          : null,
      ...(visibleStock !== undefined ? { stock: visibleStock } : {}),
      ...(reviewActive ? { rate: ratingMap?.get(p.id) ?? 0 } : {}),
      ...pricing,
    };
  });
}

const productCardSelectFields = {
  id: products.id,
  name: products.name,
  image: products.image,
  price: products.price,
  stock: products.stock,
  stock_status: products.stock_status,
  specific_stock: products.specific_stock,
  tax_id: products.tax_id,
  discount_id: products.discount_id,
  flash_discount_id: products.flash_discount_id,
  custom_label_id: products.custom_label_id,
};

// 1. Products (optionally filtered by category_id and search, paginated)
export async function getUserProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const categoryId = req.query.category_id as string | undefined;
  const search = extractSearchTerm(req);
  const { page, limit, offset } = getPaginationParams(req);

  const conditions: SQL[] = [
    eq(products.published, true),
    inArray(products.visibility, ["online", "all"]),
  ];
  if (categoryId) {
    conditions.push(
      or(eq(products.category_id, categoryId), eq(products.sub_category_id, categoryId))!
    );
  }
  const searchCondition = buildProductSearchCondition(search);
  if (searchCondition) {
    conditions.push(searchCondition);
  }
  const whereClause = and(...conditions);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(products)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select(productCardSelectFields)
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

async function fetchDiscountedProducts(
  db: MySql2Database<typeof tenantSchema>,
  options: {
    page: number;
    limit: number;
    offset: number;
    lang?: string;
    discountId?: string;
  }
) {
  const { page, limit, offset, lang, discountId } = options;
  const now = new Date();

  const conditions: SQL[] = [
    eq(products.published, true),
    inArray(products.visibility, ["online", "all"]),
    isNotNull(products.discount_id),
    eq(discounts.status, true),
    // Exclude products that currently have an active flash discount
    or(
      isNull(products.flash_discount_id),
      isNull(flashDiscounts.id),
      eq(flashDiscounts.status, false),
      gt(flashDiscounts.start_date, now),
      lt(flashDiscounts.end_date, now)
    )!,
  ];

  if (discountId) {
    conditions.push(eq(products.discount_id, discountId));
  }

  const whereClause = and(...conditions);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(products)
    .innerJoin(discounts, eq(products.discount_id, discounts.id))
    .leftJoin(flashDiscounts, eq(products.flash_discount_id, flashDiscounts.id))
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      image: products.image,
      price: products.price,
      stock: products.stock,
      stock_status: products.stock_status,
      specific_stock: products.specific_stock,
      tax_id: products.tax_id,
      discount_id: products.discount_id,
      flash_discount_id: products.flash_discount_id,
      custom_label_id: products.custom_label_id,
    })
    .from(products)
    .innerJoin(discounts, eq(products.discount_id, discounts.id))
    .leftJoin(flashDiscounts, eq(products.flash_discount_id, flashDiscounts.id))
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  const formatted = await formatProductCards(db, rows, lang, now);

  return {
    products: formatted,
    pagination: buildPaginationMeta(total, page, limit),
  };
}

// 2. Products with active discount (excluding products with active flash discount, paginated)
export async function getUserDiscountedProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);

  const result = await fetchDiscountedProducts(db, { page, limit, offset, lang });
  return SuccessResponse(res, result, 200);
}

// 2b. Products by specific discount_id (active discount, excluding active flash discount, paginated)
export async function getUserProductsByDiscount(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { discount_id } = req.params;
  const { page, limit, offset } = getPaginationParams(req);

  const result = await fetchDiscountedProducts(db, {
    page,
    limit,
    offset,
    lang,
    discountId: discount_id,
  });
  return SuccessResponse(res, result, 200);
}

// 3. Products with active flash discount (flash_discount_id IS NOT NULL, status = true, now between start_date & end_date, paginated)
export async function getUserFlashDiscountProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const search = extractSearchTerm(req);
  const { page, limit, offset } = getPaginationParams(req);
  const now = new Date();

  const conditions: SQL[] = [
    eq(products.published, true),
    inArray(products.visibility, ["online", "all"]),
    isNotNull(products.flash_discount_id),
    eq(flashDiscounts.status, true),
    lte(flashDiscounts.start_date, now),
    gte(flashDiscounts.end_date, now),
  ];
  const searchCondition = buildProductSearchCondition(search, {
    json: [flashDiscounts.name],
  });
  if (searchCondition) {
    conditions.push(searchCondition);
  }
  const whereClause = and(...conditions);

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
      stock: products.stock,
      stock_status: products.stock_status,
      specific_stock: products.specific_stock,
      tax_id: products.tax_id,
      discount_id: products.discount_id,
      flash_discount_id: products.flash_discount_id,
      custom_label_id: products.custom_label_id,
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

async function buildProductDetailsList(
  db: MySql2Database<typeof tenantSchema>,
  productRows: Array<{
    id: string;
    name: { [key: string]: string };
    description: { [key: string]: string } | null;
    image: string;
    price: string;
    stock: number;
    stock_status: StockStatus;
    specific_stock: number | null;
    gallery: unknown;
    tax_id: string | null;
    discount_id: string | null;
    flash_discount_id: string | null;
    custom_label_id?: string | null;
  }>,
  lang?: string,
  customerId?: string
) {
  if (productRows.length === 0) return [];

  const productIds = productRows.map((p) => p.id);
  const [{ taxMap, discountMap, flashDiscountMap }, joinedRows, reviewActive, customLabelMap] = await Promise.all([
    loadPricingMapsForProducts(db, productRows),
    db
      .select({
        product_id: productAttributes.product_id,
        attribute_id: attributes.id,
        attribute_name: attributes.name,
        value_id: values.id,
        value_name: values.name,
        value_code: values.value,
      })
      .from(productAttributes)
      .innerJoin(attributes, eq(productAttributes.attribute_id, attributes.id))
      .leftJoin(values, eq(values.attribute_id, attributes.id))
      .where(inArray(productAttributes.product_id, productIds)),
    isReviewActive(db),
    loadCustomLabelsMap(
      db,
      productRows.map((r) => ({ custom_label_id: r.custom_label_id ?? null }))
    ),
  ]);

  const ratingMap = reviewActive ? await loadProductRatingsMap(db, productIds) : null;

  const productAttrMap = new Map<
    string,
    Map<string, { id: string; name: string; values: Array<{ id: string; name: string }> }>
  >();

  for (const row of joinedRows) {
    if (!productAttrMap.has(row.product_id)) {
      productAttrMap.set(row.product_id, new Map());
    }
    const attrMap = productAttrMap.get(row.product_id)!;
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

  return Promise.all(
    productRows.map(async (p) => {
      const pricing = calculateProductPricing(
        p.price,
        p.tax_id ? taxMap.get(p.tax_id) : null,
        p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null,
        p.discount_id ? discountMap.get(p.discount_id) : null
      );
      const galleryRaw = parseJsonIfNeeded(p.gallery);
      const visibleStock = resolveVisibleStock(p.stock, p.stock_status, p.specific_stock);

      let canReview = false;
      if (reviewActive && customerId) {
        const [alreadyReviewed, hasDelivered] = await Promise.all([
          hasCustomerReviewedProduct(db, customerId, p.id),
          hasDeliveredOrderWithProduct(db, customerId, p.id),
        ]);
        canReview = !alreadyReviewed && hasDelivered;
      }

      return {
        id: p.id,
        name: getLocalizedText(p.name, lang),
        image: p.image,
        custom_label:
          p.custom_label_id && customLabelMap.has(p.custom_label_id)
            ? getLocalizedText(customLabelMap.get(p.custom_label_id), lang)
            : null,
        gallery: Array.isArray(galleryRaw) ? galleryRaw : [],
        ...(visibleStock !== undefined ? { stock: visibleStock } : {}),
        ...(reviewActive ? { rate: ratingMap?.get(p.id) ?? 0 } : {}),
        can_review: canReview,
        ...pricing,
        attributes: Array.from(productAttrMap.get(p.id)?.values() ?? []),
      };
    })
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
      description: products.description,
      category_id: products.category_id,
      sub_category_id: products.sub_category_id,
      size_chart_id: products.size_chart_id,
      image: products.image,
      price: products.price,
      stock: products.stock,
      stock_status: products.stock_status,
      specific_stock: products.specific_stock,
      gallery: products.gallery,
      tax_id: products.tax_id,
      discount_id: products.discount_id,
      flash_discount_id: products.flash_discount_id,
      warrantly_note: products.warrantly_note,
      warranty_id: warranties.id,
      warranty_text: warranties.text,
      warranty_period: warranties.period,
      warranty_logo: warranties.logo,
      custom_label_name: customLabels.name,
    })
    .from(products)
    .leftJoin(warranties, eq(products.warrantly_id, warranties.id))
    .leftJoin(customLabels, eq(products.custom_label_id, customLabels.id))
    .where(and(eq(products.id, id), eq(products.published, true), inArray(products.visibility, ["online", "all"])))
    .limit(1);

  if (!p) throw new NotFound("Product not found");

  const [{ taxMap, discountMap, flashDiscountMap }, variantRows, tierRows] = await Promise.all([
    loadPricingMapsForProducts(db, [p]),
    db.select().from(productValues).where(eq(productValues.product_id, id)),
    db
      .select()
      .from(productPriceTiers)
      .where(eq(productPriceTiers.product_id, id))
      .orderBy(asc(productPriceTiers.quantity)),
  ]);

  const taxRule = p.tax_id ? taxMap.get(p.tax_id) : null;
  const flashRule = p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null;
  const discountRule = p.discount_id ? discountMap.get(p.discount_id) : null;

  const pricing = calculateProductPricing(p.price, taxRule, flashRule, discountRule);

  const productPriceTiersFormatted = tierRows
    .filter((t) => !t.product_value_id)
    .map((t) => ({
      id: t.id,
      quantity: t.quantity,
      ...calculateProductPricing(t.price, taxRule, flashRule, discountRule),
    }));

  const variantTiersMap = new Map<
    string,
    Array<{ id: string; quantity: number; price: number; tax: number; discount: number; final_price: number }>
  >();
  for (const t of tierRows) {
    if (!t.product_value_id) continue;
    const list = variantTiersMap.get(t.product_value_id) ?? [];
    list.push({
      id: t.id,
      quantity: t.quantity,
      ...calculateProductPricing(t.price, taxRule, flashRule, discountRule),
    });
    variantTiersMap.set(t.product_value_id, list);
  }

  // Load all value & attribute details strictly for values present in variants
  const allValueIds = Array.from(
    new Set(variantRows.flatMap((v: any) => parseValueIds(v.value_ids)))
  );
  const valueRows = allValueIds.length > 0
    ? await db
        .select({
          id: values.id,
          name: values.name,
          value: values.value,
          attribute_id: attributes.id,
          attribute_name: attributes.name,
        })
        .from(values)
        .innerJoin(attributes, eq(values.attribute_id, attributes.id))
        .where(inArray(values.id, allValueIds))
    : [];

  const valueMap = new Map<string, { id: string; name: string }>(
    valueRows.map((v) => [
      v.id,
      {
        id: v.id,
        name: getLocalizedText(v.name, lang),
      },
    ])
  );

  const formattedVariants = variantRows.map((v: any) => {
    const valueIds = parseValueIds(v.value_ids);
    return {
      id: v.id,
      value_ids: valueIds.map((vid) => valueMap.get(vid)).filter(Boolean),
      quantity: v.quantity,
      image: v.image,
      ...calculateProductPricing(v.price, taxRule, flashRule, discountRule),
      price_tiers: variantTiersMap.get(v.id) ?? [],
    };
  });

  // Build unique attributes & values strictly from variant values
  const attrMap = new Map<
    string,
    { id: string; name: string; values: Map<string, { id: string; name: string; value: string | null }> }
  >();

  for (const row of valueRows) {
    if (!attrMap.has(row.attribute_id)) {
      attrMap.set(row.attribute_id, {
        id: row.attribute_id,
        name: getLocalizedText(row.attribute_name, lang),
        values: new Map(),
      });
    }
    attrMap.get(row.attribute_id)!.values.set(row.id, {
      id: row.id,
      name: getLocalizedText(row.name, lang),
      value: row.value ?? null,
    });
  }

  const galleryRaw = parseJsonIfNeeded(p.gallery);
  const visibleStock = resolveVisibleStock(p.stock, p.stock_status, p.specific_stock);
  const reviewActive = await isReviewActive(db);
  const ratingMap = reviewActive ? await loadProductRatingsMap(db, [p.id]) : null;

  let canReview = false;
  const customerId = req.user?.id;
  if (reviewActive && customerId) {
    const [alreadyReviewed, hasDelivered] = await Promise.all([
      hasCustomerReviewedProduct(db, customerId, p.id),
      hasDeliveredOrderWithProduct(db, customerId, p.id),
    ]);
    canReview = !alreadyReviewed && hasDelivered;
  }

  const effectiveSizeChartId = await resolveProductSizeChartId(db, {
    size_chart_id: p.size_chart_id,
    sub_category_id: p.sub_category_id,
    category_id: p.category_id,
  });

  return SuccessResponse(
    res,
    {
      product: {
        id: p.id,
        name: getLocalizedText(p.name, lang),
        description: p.description ? getLocalizedText(p.description, lang) : null,
        image: p.image,
        has_size_chart: Boolean(effectiveSizeChartId),
        size_chart_id: effectiveSizeChartId,
        custom_label: p.custom_label_name ? getLocalizedText(p.custom_label_name, lang) : null,
        gallery: Array.isArray(galleryRaw) ? galleryRaw : [],
        ...(visibleStock !== undefined ? { stock: visibleStock } : {}),
        ...(reviewActive ? { rate: ratingMap?.get(p.id) ?? 0 } : {}),
        can_review: canReview,
        warrantly_note: p.warrantly_note,
        warranty: p.warranty_id
          ? {
              id: p.warranty_id,
              text: getLocalizedText(p.warranty_text, lang),
              period: p.warranty_period,
              logo: p.warranty_logo,
            }
          : null,
        ...pricing,
        price_tiers: productPriceTiersFormatted,
        variants: formattedVariants,
        attributes: Array.from(attrMap.values()).map((a) => ({
          id: a.id,
          name: a.name,
          values: Array.from(a.values.values()),
        })),
      },
    },
    200
  );
}

// 4.1 Public Products List (no auth, no api_key, no image/gallery/rate/can_review, excludes stock < 1)
export async function getPublicProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const rawRows = await db
    .select({
      id: products.id,
      name: products.name,
      price: products.price,
      stock: products.stock,
      stock_status: products.stock_status,
      specific_stock: products.specific_stock,
      tax_id: products.tax_id,
      discount_id: products.discount_id,
      flash_discount_id: products.flash_discount_id,
      custom_label_name: customLabels.name,
    })
    .from(products)
    .leftJoin(customLabels, eq(products.custom_label_id, customLabels.id))
    .where(and(eq(products.published, true), inArray(products.visibility, ["online", "all"]), gte(products.stock, 1)))
    .orderBy(desc(products.createdAt));

  const rows = rawRows.filter((p) => {
    if (p.stock_status === "specific" && p.specific_stock !== null && p.specific_stock < 1) {
      return false;
    }
    return p.stock >= 1;
  });

  if (rows.length === 0) {
    return SuccessResponse(res, { products: [] }, 200);
  }

  const productIds = rows.map((p) => p.id);
  const [{ taxMap, discountMap, flashDiscountMap }, joinedRows, variantRows] = await Promise.all([
    loadPricingMapsForProducts(db, rows),
    db
      .select({
        product_id: productAttributes.product_id,
        attribute_id: attributes.id,
        attribute_name: attributes.name,
        value_id: values.id,
        value_name: values.name,
        value_code: values.value,
      })
      .from(productAttributes)
      .innerJoin(attributes, eq(productAttributes.attribute_id, attributes.id))
      .leftJoin(values, eq(values.attribute_id, attributes.id))
      .where(inArray(productAttributes.product_id, productIds)),
    db
      .select({
        product_id: productValues.product_id,
        value_ids: productValues.value_ids,
        quantity: productValues.quantity,
      })
      .from(productValues)
      .where(inArray(productValues.product_id, productIds)),
  ]);

  // Track which products have variants and which value_ids have quantity >= 1
  const productsWithVariants = new Set<string>();
  const inStockValueIdsByProduct = new Map<string, Set<string>>();
  for (const v of variantRows) {
    productsWithVariants.add(v.product_id);
    if (Number(v.quantity) >= 1) {
      if (!inStockValueIdsByProduct.has(v.product_id)) {
        inStockValueIdsByProduct.set(v.product_id, new Set());
      }
      const allowedSet = inStockValueIdsByProduct.get(v.product_id)!;
      for (const valId of parseValueIds(v.value_ids)) {
        allowedSet.add(valId);
      }
    }
  }

  const productAttrMap = new Map<
    string,
    Map<string, { id: string; name: string; values: Map<string, { id: string; name: string; value: string | null }> }>
  >();

  for (const row of joinedRows) {
    if (!productAttrMap.has(row.product_id)) {
      productAttrMap.set(row.product_id, new Map());
    }
    const attrMap = productAttrMap.get(row.product_id)!;
    if (!attrMap.has(row.attribute_id)) {
      attrMap.set(row.attribute_id, {
        id: row.attribute_id,
        name: getLocalizedText(row.attribute_name, lang),
        values: new Map(),
      });
    }
    if (row.value_id) {
      const hasVariants = productsWithVariants.has(row.product_id);
      const allowedSet = inStockValueIdsByProduct.get(row.product_id);
      if (!hasVariants || allowedSet?.has(row.value_id)) {
        attrMap.get(row.attribute_id)!.values.set(row.value_id, {
          id: row.value_id,
          name: getLocalizedText(row.value_name, lang),
          value: row.value_code ?? null,
        });
      }
    }
  }

  const formatted = rows.map((p) => {
    const pricing = calculateProductPricing(
      p.price,
      p.tax_id ? taxMap.get(p.tax_id) : null,
      p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null,
      p.discount_id ? discountMap.get(p.discount_id) : null
    );
    const visibleStock = resolveVisibleStock(p.stock, p.stock_status, p.specific_stock);
    const attrs = Array.from(productAttrMap.get(p.id)?.values() ?? [])
      .map((a) => ({
        id: a.id,
        name: a.name,
        values: Array.from(a.values.values()),
      }))
      .filter((a) => a.values.length > 0);

    return {
      id: p.id,
      name: getLocalizedText(p.name, lang),
      custom_label: p.custom_label_name ? getLocalizedText(p.custom_label_name, lang) : null,
      ...(visibleStock !== undefined ? { stock: visibleStock } : {}),
      ...pricing,
      attributes: attrs,
    };
  });

  return SuccessResponse(res, { products: formatted }, 200);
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
    .where(and(eq(products.id, product_id), eq(products.published, true), inArray(products.visibility, ["online", "all"])))
    .limit(1);

  if (!p) throw new NotFound("Product not found");

  const variant = await findMatchingVariant(db, product_id, value_ids);
  if (!variant) throw new NotFound("Product variant not found");

  const [{ taxMap, discountMap, flashDiscountMap }, variantTiers] = await Promise.all([
    loadPricingMapsForProducts(db, [p]),
    loadApplicablePriceTiers(db, product_id, variant.id),
  ]);
  const taxRule = p.tax_id ? taxMap.get(p.tax_id) : null;
  const flashRule = p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null;
  const discountRule = p.discount_id ? discountMap.get(p.discount_id) : null;

  const pricing = calculateProductPricing(variant.price, taxRule, flashRule, discountRule);
  const priceTiersFormatted = variantTiers.map((t) => ({
    quantity: t.quantity,
    ...calculateProductPricing(t.price, taxRule, flashRule, discountRule),
  }));

  const variantValueIds = parseValueIds(variant.value_ids);
  const valueRows =
    variantValueIds.length > 0
      ? await db
          .select({ id: values.id, name: values.name, value: values.value })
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
        price_tiers: priceTiersFormatted,
        values: valueRows.map((v) => ({
          id: v.id,
          name: getLocalizedText(v.name, lang),
          value: v.value ?? null,
        })),
      },
    },
    200
  );
}

// 6. Products filtered by Brand ID (formatted like sub_admin/products, paginated)
export async function getUserProductsByBrand(req: Request, res: Response) {
  const db = req.db;
  const { brand_id } = req.params;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);

  const whereClause = and(eq(products.published, true), inArray(products.visibility, ["online", "all"]), eq(products.brand_id, brand_id));

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(products)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const allProducts = await db
    .select({
      id: products.id,
      name: products.name,
      description: products.description,
      category_id: products.category_id,
      category_name: categories.name,
      sub_category_id: products.sub_category_id,
      brand_id: products.brand_id,
      brand_name: brands.name,
      discount_id: products.discount_id,
      discount_name: discounts.name,
      flash_discount_id: products.flash_discount_id,
      flash_discount_name: flashDiscounts.name,
      tax_id: products.tax_id,
      tax_name: taxes.name,
      custom_label_name: customLabels.name,
      warrantly_id: products.warrantly_id,
      warranty_text: warranties.text,
      warrantly_note: products.warrantly_note,
      today_deal: products.today_deal,
      free_shipping: products.free_shipping,
      shipping_days: products.shipping_days,
      stock: products.stock,
      stock_status: products.stock_status,
      specific_stock: products.specific_stock,
      price: products.price,
      image: products.image,
      gallery: products.gallery,
      published: products.published,
      createdAt: products.createdAt,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .leftJoin(categories, eq(products.category_id, categories.id))
    .leftJoin(brands, eq(products.brand_id, brands.id))
    .leftJoin(discounts, eq(products.discount_id, discounts.id))
    .leftJoin(flashDiscounts, eq(products.flash_discount_id, flashDiscounts.id))
    .leftJoin(taxes, eq(products.tax_id, taxes.id))
    .leftJoin(customLabels, eq(products.custom_label_id, customLabels.id))
    .leftJoin(warranties, eq(products.warrantly_id, warranties.id))
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  const productIds = allProducts.map((p) => p.id);
  const [allVariants, reviewActive] = await Promise.all([
    productIds.length > 0
      ? db.select().from(productValues).where(inArray(productValues.product_id, productIds))
      : Promise.resolve([]),
    isReviewActive(db),
  ]);
  const ratingMap = reviewActive ? await loadProductRatingsMap(db, productIds) : null;

  const formatted = allProducts.map((p) => {
    const variants = allVariants
      .filter((v) => v.product_id === p.id)
      .map((v) => ({
        ...v,
        value_ids: parseValueIds(v.value_ids),
      }));
    const galleryRaw = parseJsonIfNeeded(p.gallery);
    const visibleStock = resolveVisibleStock(p.stock, p.stock_status, p.specific_stock);
    return {
      id: p.id,
      name: getLocalizedText(p.name, lang),
      names: parseJsonIfNeeded(p.name),
      description: getLocalizedText(p.description, lang),
      descriptions: parseJsonIfNeeded(p.description),
      category: p.category_id
        ? { id: p.category_id, name: getLocalizedText(p.category_name, lang) }
        : null,
      sub_category: p.sub_category_id ? { id: p.sub_category_id } : null,
      brand: p.brand_id ? { id: p.brand_id, name: p.brand_name || "" } : null,
      discount: p.discount_id
        ? { id: p.discount_id, name: getLocalizedText(p.discount_name, lang) }
        : null,
      flash_discount: p.flash_discount_id
        ? { id: p.flash_discount_id, name: getLocalizedText(p.flash_discount_name, lang) }
        : null,
      tax: p.tax_id ? { id: p.tax_id, name: getLocalizedText(p.tax_name, lang) } : null,
      custom_label: p.custom_label_name ? getLocalizedText(p.custom_label_name, lang) : null,
      warranty: p.warrantly_id
        ? { id: p.warrantly_id, name: getLocalizedText(p.warranty_text, lang) }
        : null,
      warrantly_note: p.warrantly_note,
      today_deal: p.today_deal,
      free_shipping: p.free_shipping,
      shipping_days: p.shipping_days,
      ...(visibleStock !== undefined ? { stock: visibleStock } : {}),
      ...(reviewActive ? { rate: ratingMap?.get(p.id) ?? 0 } : {}),
      price: p.price,
      image: p.image,
      gallery: Array.isArray(galleryRaw) ? galleryRaw : [],
      published: p.published,
      variants,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  });

  return SuccessResponse(
    res,
    {
      products: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 7. Upsaling: Get recommended products (id, name) for a given product_id
export async function getUserProductUpsaling(req: Request, res: Response) {
  const db = req.db;
  const { product_id } = req.params;
  const lang = extractLang(req);

  const [product] = await db
    .select({
      id: products.id,
      recomm_products_ids: products.recomm_products_ids,
    })
    .from(products)
    .where(and(eq(products.id, product_id), eq(products.published, true), inArray(products.visibility, ["online", "all"])))
    .limit(1);

  if (!product) throw new NotFound("Product not found");

  const parsed = parseJsonIfNeeded(product.recomm_products_ids);
  const recommIds = Array.isArray(parsed)
    ? Array.from(new Set(parsed.map((id) => String(id).trim()).filter(Boolean)))
    : [];

  let recommProducts: Array<{ id: string; name: string }> = [];
  if (recommIds.length > 0) {
    const rows = await db
      .select({ id: products.id, name: products.name })
      .from(products)
      .where(and(inArray(products.id, recommIds), eq(products.published, true), inArray(products.visibility, ["online", "all"])));

    recommProducts = rows.map((rp) => ({
      id: rp.id,
      name: getLocalizedText(rp.name, lang),
    }));
  }

  return SuccessResponse(res, { recomm_products_ids: recommProducts }, 200);
}

// 8. Best Seller: Top 10 published products ordered by seller_count DESC
export async function getUserBestSellerProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const rows = await db
    .select(productCardSelectFields)
    .from(products)
    .where(and(eq(products.published, true), inArray(products.visibility, ["online", "all"])))
    .orderBy(desc(products.seller_count))
    .limit(10);

  const formatted = await formatProductCards(db, rows, lang);

  return SuccessResponse(res, { products: formatted }, 200);
}

// 9. Featured Products: Published products with is_featured = true, paginated
export async function getUserFeaturedProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);

  const whereClause = and(eq(products.published, true), inArray(products.visibility, ["online", "all"]), eq(products.is_featured, true));

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(products)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select(productCardSelectFields)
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

// 10. Submit Product Review (Authenticated Customer)
export { getUserBundles, getUserBundleById } from "./bundles";

export async function reviewUserProduct(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const { product_id, rate } = req.body as { product_id: string; rate: number };

  const reviewActive = await isReviewActive(db);
  if (!reviewActive) {
    throw new BadRequest("Product reviews are currently disabled");
  }

  const [product] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.id, product_id), eq(products.published, true), inArray(products.visibility, ["online", "all"])))
    .limit(1);

  if (!product) {
    throw new NotFound("Product not found");
  }

  const [alreadyReviewed, hasDelivered] = await Promise.all([
    hasCustomerReviewedProduct(db, customerId, product_id),
    hasDeliveredOrderWithProduct(db, customerId, product_id),
  ]);

  if (alreadyReviewed) {
    throw new BadRequest("You have already reviewed this product");
  }

  if (!hasDelivered) {
    throw new BadRequest("You can only review products from delivered orders");
  }

  const formattedRate = Number(rate).toFixed(2);
  await db.insert(customerReviews).values({
    product_id,
    customer_id: customerId,
    rate: formattedRate,
  });

  const [createdReview] = await db
    .select()
    .from(customerReviews)
    .where(
      and(
        eq(customerReviews.product_id, product_id),
        eq(customerReviews.customer_id, customerId)
      )
    )
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Review submitted successfully",
      review: createdReview,
    },
    201
  );
}
