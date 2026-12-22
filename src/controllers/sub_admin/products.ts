import { Request, Response } from "express";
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
  sizeCharts,
  productAttributes,
  attributes,
  values,
  bundleItems,
} from "../../models/schema";
import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import {
  getProductLocationStocks,
  hasActiveSerials,
} from "../../services/pos/productLocationStockService";
import { toDecimalStr, toNum } from "../../services/pos/helpers";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { uploadImage, updateImage, deleteImage } from "../../services/imageService";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { parseValueIds } from "../../utils/pricing";
import { randomInt, randomUUID } from "crypto";
import {
  deleteProductsWithDependencies,
  shouldDeleteChildren,
} from "../../services/cascadeDeleteService";
import {
  generateProductImportTemplateBuffer,
  importProductsFromExcel,
} from "../../services/productImportService";

function normalizeRecommendedIds(recommProductsIds: unknown): string[] {
  const parsed = parseJsonIfNeeded(recommProductsIds);
  if (!Array.isArray(parsed)) return [];
  return Array.from(new Set(parsed.map((id) => String(id).trim()).filter(Boolean)));
}

function normalizeVariantValueIds(valueIds: Array<string | { id: string }>): string[] {
  return valueIds
    .map((item) => (typeof item === "string" ? item : item.id))
    .map((id) => String(id).trim())
    .filter(Boolean);
}

async function validateRecommendedProductIds(
  db: MySql2Database<typeof tenantSchema>,
  recommProductsIds: unknown,
  excludeProductId?: string
): Promise<string[]> {
  const uniqueIds = normalizeRecommendedIds(recommProductsIds);
  if (uniqueIds.length === 0) return [];

  if (excludeProductId && uniqueIds.includes(excludeProductId)) {
    throw new BadRequest("A product cannot recommend itself");
  }

  const existing = await db
    .select({ id: products.id })
    .from(products)
    .where(inArray(products.id, uniqueIds));

  if (existing.length !== uniqueIds.length) {
    throw new NotFound("One or more recommended products not found");
  }

  return uniqueIds;
}

async function loadRecommendedProductsMap(
  db: MySql2Database<typeof tenantSchema>,
  allIds: string[],
  lang?: string
): Promise<Map<string, { id: string; name: string }>> {
  const uniqueIds = Array.from(new Set(allIds));
  if (uniqueIds.length === 0) return new Map();

  const rows = await db
    .select({ id: products.id, name: products.name })
    .from(products)
    .where(inArray(products.id, uniqueIds));

  return new Map(
    rows.map((r) => [r.id, { id: r.id, name: getLocalizedText(r.name, lang) }])
  );
}

type PriceTierInput = { quantity: number; price: string | number };

async function insertPriceTiers(
  db: MySql2Database<typeof tenantSchema>,
  productId: string,
  productValueId: string | null,
  tiers?: PriceTierInput[]
) {
  if (!Array.isArray(tiers) || tiers.length === 0) return;
  await db.insert(productPriceTiers).values(
    tiers.map((t) => ({
      product_id: productId,
      product_value_id: productValueId,
      quantity: Number(t.quantity),
      price: String(t.price),
    }))
  );
}

function groupPriceTiers(
  tiers: Array<{ id: string; product_id: string; product_value_id: string | null; quantity: number; price: string }>
) {
  const productTiersMap = new Map<string, Array<{ id: string; quantity: number; price: string }>>();
  const variantTiersMap = new Map<string, Array<{ id: string; quantity: number; price: string }>>();

  for (const t of tiers) {
    const item = { id: t.id, quantity: t.quantity, price: t.price };
    if (t.product_value_id) {
      const list = variantTiersMap.get(t.product_value_id) ?? [];
      list.push(item);
      variantTiersMap.set(t.product_value_id, list);
    } else {
      const list = productTiersMap.get(t.product_id) ?? [];
      list.push(item);
      productTiersMap.set(t.product_id, list);
    }
  }

  return { productTiersMap, variantTiersMap };
}

// 1. Get All Products with Localized Relations & Variants (Paginated)
export async function getAllProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);
  const categoryId = typeof req.query.category_id === "string" ? req.query.category_id.trim() : "";
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

  const conditions = [];
  if (categoryId) {
    conditions.push(or(eq(products.category_id, categoryId), eq(products.sub_category_id, categoryId)));
  }
  if (search) {
    const pattern = `%${search.toLowerCase()}%`;
    conditions.push(
      or(
        sql`LOWER(COALESCE(CAST(JSON_EXTRACT(${products.name}, '$.*') AS CHAR), CAST(${products.name} AS CHAR))) LIKE ${pattern}`,
        sql`LOWER(COALESCE(CAST(JSON_EXTRACT(${products.description}, '$.*') AS CHAR), CAST(${products.description} AS CHAR))) LIKE ${pattern}`
      )
    );
  }

  const whereCondition = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(products)
    .where(whereCondition);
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
      custom_label_id: products.custom_label_id,
      custom_label_name: customLabels.name,
      warrantly_id: products.warrantly_id,
      warranty_text: warranties.text,
      warrantly_note: products.warrantly_note,
      size_chart_id: products.size_chart_id,
      size_chart_name: sizeCharts.name,
      today_deal: products.today_deal,
      free_shipping: products.free_shipping,
      shipping_days: products.shipping_days,
      stock: products.stock,
      price: products.price,
      image: products.image,
      gallery: products.gallery,
      published: products.published,
      seller_count: products.seller_count,
      is_featured: products.is_featured,
      recomm_products_ids: products.recomm_products_ids,
      related_stock: products.related_stock,
      stock_status: products.stock_status,
      specific_stock: products.specific_stock,
      code: products.code,
      scan_code: products.scan_code,
      unit_id: products.unit_id,
      has_serial: products.has_serial,
      alert_stock: products.alert_stock,
      alert_expiry_date_by_days: products.alert_expiry_date_by_days,
      visibility: products.visibility,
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
    .leftJoin(sizeCharts, eq(products.size_chart_id, sizeCharts.id))
    .where(whereCondition)
    .limit(limit)
    .offset(offset);

  // Fetch all variants and recommended products for these products
  const productIds = allProducts.map((p) => p.id);
  const allRecommIds = allProducts.flatMap((p) => normalizeRecommendedIds(p.recomm_products_ids));
  const [allVariants, recommProductsMap] = await Promise.all([
    productIds.length > 0
      ? db.select().from(productValues).where(inArray(productValues.product_id, productIds))
      : Promise.resolve([]),
    loadRecommendedProductsMap(db, allRecommIds, lang),
  ]);

  const formatted = allProducts.map((p) => {
    const variants = allVariants.filter((v) => v.product_id === p.id);
    const recommIds = normalizeRecommendedIds(p.recomm_products_ids);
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
      warranty: p.warrantly_id
        ? { id: p.warrantly_id, name: getLocalizedText(p.warranty_text, lang) }
        : null,
      warrantly_note: p.warrantly_note,
      today_deal: p.today_deal,
      free_shipping: p.free_shipping,
      shipping_days: p.shipping_days,
      stock: p.stock,
      price: p.price,
      image: p.image,
      gallery: p.gallery || [],
      published: p.published,
      seller_count: p.seller_count,
      is_featured: p.is_featured,
      recomm_products_ids: recommIds
        .map((rid) => recommProductsMap.get(rid))
        .filter((item): item is { id: string; name: string } => Boolean(item)),
      related_stock: p.related_stock,
      stock_status: p.stock_status,
      specific_stock: p.specific_stock,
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

// 2. Relational Lists Endpoint for Creating / Editing Products
export async function getProductLists(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;

  // Categories (only categories that have at least one child category)
  const allCategories = await db
    .select({
      id: categories.id,
      name: categories.name,
      category_id: categories.category_id,
    })
    .from(categories);
  const parentCategoryIds = new Set(
    allCategories
      .map((c) => c.category_id)
      .filter((id): id is string => Boolean(id))
  );
  const categoriesList = allCategories
    .filter((c) => parentCategoryIds.has(c.id))
    .map((c) => ({
      id: c.id,
      name: getLocalizedText(c.name, lang),
    }));

  // Brands
  const brandsList = await db
    .select({ id: brands.id, name: brands.name })
    .from(brands);

  // Discounts
  const discountsRaw = await db
    .select({ id: discounts.id, name: discounts.name })
    .from(discounts)
    .where(eq(discounts.status, true));
  const discountsList = discountsRaw.map((d) => ({
    id: d.id,
    name: getLocalizedText(d.name, lang),
  }));

  // Flash Discounts
  const flashDiscountsRaw = await db
    .select({ id: flashDiscounts.id, name: flashDiscounts.name })
    .from(flashDiscounts)
    .where(eq(flashDiscounts.status, true));
  const flashDiscountsList = flashDiscountsRaw.map((fd) => ({
    id: fd.id,
    name: getLocalizedText(fd.name, lang),
  }));

  // Taxes
  const taxesRaw = await db
    .select({ id: taxes.id, name: taxes.name })
    .from(taxes)
    .where(eq(taxes.status, true));
  const taxesList = taxesRaw.map((t) => ({
    id: t.id,
    name: getLocalizedText(t.name, lang),
  }));

  // Warranties
  const warrantiesRaw = await db
    .select({ id: warranties.id, text: warranties.text })
    .from(warranties);
  const warrantiesList = warrantiesRaw.map((w) => ({
    id: w.id,
    name: getLocalizedText(w.text, lang),
  }));

  // Custom Labels (status = true)
  const customLabelsRaw = await db
    .select({ id: customLabels.id, name: customLabels.name })
    .from(customLabels)
    .where(eq(customLabels.status, true));
  const customLabelsList = customLabelsRaw.map((cl) => ({
    id: cl.id,
    name: getLocalizedText(cl.name, lang),
  }));

  // Size Charts
  const sizeChartsRaw = await db
    .select({ id: sizeCharts.id, name: sizeCharts.name })
    .from(sizeCharts);
  const sizeChartsList = sizeChartsRaw.map((sc) => ({
    id: sc.id,
    name: getLocalizedText(sc.name, lang),
  }));

  return SuccessResponse(
    res,
    {
      categories: categoriesList,
      brands: brandsList,
      discounts: discountsList,
      flash_discounts: flashDiscountsList,
      taxes: taxesList,
      warranties: warrantiesList,
      custom_labels: customLabelsList,
      size_charts: sizeChartsList,
    },
    200
  );
}

// 2. Relational Lists Endpoint for Creating / Editing Products
export async function allCategories(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;

  // Categories (only categories that have at least one child category)
  const allCategories = await db
    .select({
      id: categories.id,
      name: categories.name,
      category_id: categories.category_id,
    })
    .from(categories);
    const allCategoriesList = allCategories.map((d) => ({
    id: d.id,
    name: getLocalizedText(d.name, lang),
  }));
      

  return SuccessResponse(
    res,
    {
      allCategoriesList 
    },
    200
  );
}

// 2.0.1 Leaf Child Categories by Category ID (for Product Create/Edit Cascading Select)
export async function getProductCategoryChildren(req: Request, res: Response) {
  const db = req.db;
  const { category_id } = req.params;
  const lang = req.query.lang as string | undefined;

  const allCategories = await db
    .select({
      id: categories.id,
      name: categories.name,
      category_id: categories.category_id,
    })
    .from(categories);

  const exists = allCategories.some((c) => c.id === category_id);
  if (!exists) {
    throw new NotFound("Category not found");
  }

  const childrenMap = new Map<string, typeof allCategories>();
  for (const cat of allCategories) {
    if (!cat.category_id) continue;
    const list = childrenMap.get(cat.category_id) ?? [];
    list.push(cat);
    childrenMap.set(cat.category_id, list);
  }

  // Traverse descendants until reaching leaf categories (categories with no children)
  const leafCategories: Array<{ id: string; name: string }> = [];
  const visited = new Set<string>([category_id]);
  const queue = [...(childrenMap.get(category_id) ?? [])];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);

    const children = childrenMap.get(current.id) ?? [];
    if (children.length === 0) {
      leafCategories.push({
        id: current.id,
        name: getLocalizedText(current.name, lang),
      });
    } else {
      queue.push(...children);
    }
  }

  return SuccessResponse(res, { categories: leafCategories }, 200);
}

// 2.1 Selection List Endpoint for Products themselves
export async function getProductsSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const list = await db
    .select({
      id: products.id,
      name: products.name,
    })
    .from(products)
    .where(eq(products.published, true));

  const formatted = list.map((p) => ({
    id: p.id,
    name: getLocalizedText(p.name, lang),
  }));

  return SuccessResponse(res, { products: formatted }, 200);
}

// 3. Get Product By ID
export async function getProductById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = req.query.lang as string | undefined;

  const row = await db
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
      custom_label_id: products.custom_label_id,
      custom_label_name: customLabels.name,
      warrantly_id: products.warrantly_id,
      warranty_text: warranties.text,
      warrantly_note: products.warrantly_note,
      size_chart_id: products.size_chart_id,
      size_chart_name: sizeCharts.name,
      today_deal: products.today_deal,
      free_shipping: products.free_shipping,
      shipping_days: products.shipping_days,
      stock: products.stock,
      price: products.price,
      image: products.image,
      gallery: products.gallery,
      published: products.published,
      seller_count: products.seller_count,
      is_featured: products.is_featured,
      recomm_products_ids: products.recomm_products_ids,
      related_stock: products.related_stock,
      stock_status: products.stock_status,
      specific_stock: products.specific_stock,
      code: products.code,
      scan_code: products.scan_code,
      unit_id: products.unit_id,
      has_serial: products.has_serial,
      alert_stock: products.alert_stock,
      alert_expiry_date_by_days: products.alert_expiry_date_by_days,
      visibility: products.visibility,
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
    .leftJoin(sizeCharts, eq(products.size_chart_id, sizeCharts.id))
    .where(eq(products.id, id))
    .limit(1);

  if (!row[0]) throw new NotFound("Product not found");

  const p = row[0];
  const recommIds = normalizeRecommendedIds(p.recomm_products_ids);

  const [variants, allTiers, recommProductsMap, locationStocks] = await Promise.all([
    db.select().from(productValues).where(eq(productValues.product_id, id)),
    db
      .select()
      .from(productPriceTiers)
      .where(eq(productPriceTiers.product_id, id))
      .orderBy(asc(productPriceTiers.quantity)),
    loadRecommendedProductsMap(db, recommIds, lang),
    getProductLocationStocks(db, id),
  ]);

  const { productTiersMap, variantTiersMap } = groupPriceTiers(allTiers);
  
  // Load all value names for variants
  const allValueIds = Array.from(
    new Set(variants.flatMap((v: any) => parseValueIds(v.value_ids)))
  );
  const valueNames = allValueIds.length > 0
    ? await db
        .select({
          id: values.id,
          name: values.name,
        })
        .from(values)
        .where(inArray(values.id, allValueIds))
    : [];

  const valueMap = new Map<string, { id: string; name: string }>(
    valueNames.map((v) => [
      v.id,
      {
        id: v.id,
        name: getLocalizedText(v.name, lang),
      },
    ])
  );

  const formattedVariants = variants.map((v: any) => {
    const valueIds = parseValueIds(v.value_ids);
    return {
      ...v,
      value_ids: valueIds.map((vid) => valueMap.get(vid)).filter(Boolean),
      price_tiers: variantTiersMap.get(v.id) ?? [],
    };
  });

  const product = {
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
    custom_label: p.custom_label_id
      ? { id: p.custom_label_id, name: getLocalizedText(p.custom_label_name, lang) }
      : null,
    warranty: p.warrantly_id
      ? { id: p.warrantly_id, name: getLocalizedText(p.warranty_text, lang) }
      : null,
    warrantly_note: p.warrantly_note,
    size_chart: p.size_chart_id
      ? { id: p.size_chart_id, name: getLocalizedText(p.size_chart_name, lang) }
      : null,
    today_deal: p.today_deal,
    free_shipping: p.free_shipping,
    shipping_days: p.shipping_days,
    stock: p.stock,
    price: p.price,
    image: p.image,
    gallery: p.gallery || [],
    published: p.published,
    seller_count: p.seller_count,
    is_featured: p.is_featured,
    recomm_products_ids: recommIds
      .map((rid) => recommProductsMap.get(rid))
      .filter((item): item is { id: string; name: string } => Boolean(item)),
    related_stock: p.related_stock,
    stock_status: p.stock_status,
    specific_stock: p.specific_stock,
    code: p.code ?? null,
    scanCode: p.scan_code ?? null,
    unitId: p.unit_id ?? null,
    hasSerial: Boolean(p.has_serial),
    alertStock: toNum(p.alert_stock, 0),
    alertExpiryDateByDays: p.alert_expiry_date_by_days ?? null,
    visibility: p.visibility,
    branchQuantity: locationStocks.branchQuantity,
    warehouseStock: locationStocks.warehouseStock,
    price_tiers: productTiersMap.get(p.id) ?? [],
    variants: formattedVariants,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };

  return SuccessResponse(res, { product }, 200);
}

// 4. Create Product with Images, Gallery, and Variants
export async function createProduct(req: Request, res: Response) {
  const db = req.db;
  const {
    name,
    description,
    category_id,
    sub_category_id,
    brand_id,
    discount_id,
    flash_discount_id,
    tax_id,
    custom_label_id,
    warrantly_id,
    warrantly_note,
    size_chart_id,
    today_deal,
    free_shipping,
    shipping_days,
    stock,
    price,
    published, 
    is_featured,
    recomm_products_ids,
    related_stock,
    stock_status,
    specific_stock,
    code,
    scanCode,
    unitId,
    hasSerial,
    alertStock,
    alertExpiryDateByDays,
    visibility,
    image,
    gallery,
    price_tiers,
    product_values,
  } = req.body;

  // Validate Category
  const catExists = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, category_id)).limit(1);
  if (!catExists[0]) throw new NotFound("Category not found");

  // Validate Recommended Products if provided
  const validatedRecommIds = await validateRecommendedProductIds(db, recomm_products_ids);

  // 1. Upload Main Image
  const mainImageUrl = await uploadImage(req, image, "uploads");

  // 2. Upload Gallery Images
  let galleryUrls: string[] = [];
  if (Array.isArray(gallery) && gallery.length > 0) {
    galleryUrls = await Promise.all(
      gallery.map(async (img: string) => {
        if (img.startsWith("http")) return img;
        return await uploadImage(req, img, "uploads");
      })
    );
  }

  const productId = randomUUID();

  // 3. Insert Product
  await db.insert(products).values({
    id: productId,
    name,
    description: description ?? null,
    category_id,
    sub_category_id: sub_category_id ?? null,
    brand_id: brand_id ?? null,
    discount_id: discount_id ?? null,
    flash_discount_id: flash_discount_id ?? null,
    tax_id: tax_id ?? null,
    custom_label_id: custom_label_id ?? null,
    warrantly_id: warrantly_id ?? null,
    warrantly_note: warrantly_note ?? null,
    size_chart_id: size_chart_id ?? null,
    today_deal: today_deal ?? false,
    free_shipping: free_shipping ?? false,
    shipping_days: shipping_days ?? 0,
    stock: stock !== undefined ? Number(stock) : 0,
    price: price !== undefined ? String(price) : "0.00",
    published: published ?? true,
    seller_count: 0,
    is_featured: Boolean(is_featured),
    recomm_products_ids: validatedRecommIds,
    related_stock: Boolean(related_stock),
    stock_status,
    specific_stock: stock_status === "specific" ? Number(specific_stock) : null,
    code: code ?? null,
    scan_code: scanCode ?? null,
    unit_id: unitId ?? null,
    has_serial: Boolean(hasSerial),
    alert_stock: alertStock !== undefined ? toDecimalStr(Number(alertStock), 3) : "0.000",
    alert_expiry_date_by_days: alertExpiryDateByDays ?? null,
    visibility: visibility ?? "all",
    image: mainImageUrl,
    gallery: galleryUrls,
  });

  // 4. Insert Product Price Tiers
  await insertPriceTiers(db, productId, null, price_tiers);

  // 5. Insert Variants (productValues) & their Price Tiers
  if (Array.isArray(product_values) && product_values.length > 0) {
    for (const v of product_values) {
      let variantImageUrl: string | null = null;
      if (v.image) {
        variantImageUrl = v.image.startsWith("http")
          ? v.image
          : await uploadImage(req, v.image, "uploads");
      }

      const variantId = randomUUID();
      await db.insert(productValues).values({
        id: variantId,
        product_id: productId,
        value_ids: normalizeVariantValueIds(v.value_ids),
        sku: v.sku ?? null,
        scan_code: v.scan_code ?? null,
        quantity: v.quantity !== undefined ? Number(v.quantity) : 1,
        price: v.price !== undefined ? String(v.price) : "0.00",
        image: variantImageUrl,
      });

      await insertPriceTiers(db, productId, variantId, v.price_tiers);
    }
  }

  return SuccessResponse(res, { message: "Product created successfully", id: productId }, 201);
}

// 5. Update Product with Images, Gallery, and Variants
export async function updateProduct(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const {
    name,
    description,
    category_id,
    sub_category_id,
    brand_id,
    discount_id,
    flash_discount_id,
    tax_id,
    custom_label_id,
    warrantly_id,
    warrantly_note,
    size_chart_id,
    today_deal,
    free_shipping,
    shipping_days,
    stock,
    price,
    published,
    is_featured,
    recomm_products_ids,
    related_stock,
    stock_status,
    specific_stock,
    code,
    scanCode,
    unitId,
    hasSerial,
    alertStock,
    alertExpiryDateByDays,
    visibility,
    image,
    gallery,
    price_tiers,
    product_values,
  } = req.body;

  const existing = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Product not found");

  const updateData: Partial<typeof products.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (description !== undefined) updateData.description = description;
  if (category_id !== undefined) updateData.category_id = category_id;
  if (sub_category_id !== undefined) updateData.sub_category_id = sub_category_id;
  if (brand_id !== undefined) updateData.brand_id = brand_id;
  if (discount_id !== undefined) updateData.discount_id = discount_id;
  if (flash_discount_id !== undefined) updateData.flash_discount_id = flash_discount_id;
  if (tax_id !== undefined) updateData.tax_id = tax_id;
  if (custom_label_id !== undefined) updateData.custom_label_id = custom_label_id;
  if (warrantly_id !== undefined) updateData.warrantly_id = warrantly_id;
  if (warrantly_note !== undefined) updateData.warrantly_note = warrantly_note;
  if (size_chart_id !== undefined) updateData.size_chart_id = size_chart_id;
  if (today_deal !== undefined) updateData.today_deal = today_deal;
  if (free_shipping !== undefined) updateData.free_shipping = free_shipping;
  if (shipping_days !== undefined) updateData.shipping_days = shipping_days;
  if (stock !== undefined) updateData.stock = Number(stock);
  if (price !== undefined) updateData.price = String(price);
  if (published !== undefined) updateData.published = published;
  if (is_featured !== undefined) updateData.is_featured = Boolean(is_featured);
  if (recomm_products_ids !== undefined) {
    updateData.recomm_products_ids = await validateRecommendedProductIds(db, recomm_products_ids, id);
  }
  if (related_stock !== undefined) updateData.related_stock = Boolean(related_stock);
  if (stock_status !== undefined) {
    updateData.stock_status = stock_status;
    updateData.specific_stock = stock_status === "specific" ? Number(specific_stock) : null;
  } else if (specific_stock !== undefined) {
    updateData.specific_stock = specific_stock !== null ? Number(specific_stock) : null;
  }
  if (code !== undefined) updateData.code = code ?? null;
  if (scanCode !== undefined) updateData.scan_code = scanCode ?? null;
  if (unitId !== undefined) updateData.unit_id = unitId ?? null;
  if (alertStock !== undefined) updateData.alert_stock = toDecimalStr(Number(alertStock), 3);
  if (alertExpiryDateByDays !== undefined) {
    updateData.alert_expiry_date_by_days = alertExpiryDateByDays ?? null;
  }
  if (visibility !== undefined) updateData.visibility = visibility;
  if (hasSerial !== undefined) {
    const nextHasSerial = Boolean(hasSerial);
    if (existing[0].has_serial && !nextHasSerial) {
      const stillInStock = await hasActiveSerials(db, id);
      if (stillInStock) {
        throw new ConflictError("Cannot disable hasSerial while serials are still in stock");
      }
    }
    updateData.has_serial = nextHasSerial;
  }

  // 1. Update Main Image if provided
  if (image !== undefined && image !== existing[0].image) {
    if (image.startsWith("http")) {
      updateData.image = image;
    } else {
      updateData.image = await updateImage(req, image, "uploads", existing[0].image);
    }
  }

  // 2. Update Gallery if provided
  if (gallery !== undefined) {
    const oldGallery: string[] = (existing[0].gallery as string[]) || [];
    const newGalleryList = Array.isArray(gallery) ? gallery : [];

    // Delete photos removed from old gallery
    for (const oldUrl of oldGallery) {
      if (!newGalleryList.includes(oldUrl)) {
        await deleteImage(oldUrl);
      }
    }

    // Upload any new base64 photos in new gallery
    const resolvedGalleryUrls = await Promise.all(
      newGalleryList.map(async (img: string) => {
        if (img.startsWith("http")) return img;
        return await uploadImage(req, img, "uploads");
      })
    );

    updateData.gallery = resolvedGalleryUrls;
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(products).set(updateData).where(eq(products.id, id));
  }

  // 2b. Update Product-Level Price Tiers if provided
  if (price_tiers !== undefined) {
    await db
      .delete(productPriceTiers)
      .where(and(eq(productPriceTiers.product_id, id), isNull(productPriceTiers.product_value_id)));
    await insertPriceTiers(db, id, null, price_tiers);
  }

  // 3. Update Variants if provided
  if (Array.isArray(product_values)) {
    const oldVariants = await db
      .select()
      .from(productValues)
      .where(eq(productValues.product_id, id));

    // Delete old variant images that are not retained
    const keepImageUrls = product_values
      .map((v) => v.image)
      .filter((img) => img && img.startsWith("http"));

    for (const oldV of oldVariants) {
      if (oldV.image && !keepImageUrls.includes(oldV.image)) {
        await deleteImage(oldV.image);
      }
    }

    // Clear existing variants (cascades variant price_tiers) and insert updated list
    await db.delete(productValues).where(eq(productValues.product_id, id));

    for (const v of product_values) {
      let variantImageUrl: string | null = null;
      if (v.image) {
        variantImageUrl = v.image.startsWith("http")
          ? v.image
          : await uploadImage(req, v.image, "uploads");
      }

      const variantId = randomUUID();
      await db.insert(productValues).values({
        id: variantId,
        product_id: id,
        value_ids: normalizeVariantValueIds(v.value_ids),
        sku: v.sku ?? null,
        scan_code: v.scan_code ?? null,
        quantity: v.quantity !== undefined ? Number(v.quantity) : 1,
        price: v.price !== undefined ? String(v.price) : "0.00",
        image: variantImageUrl,
      });

      await insertPriceTiers(db, id, variantId, v.price_tiers);
    }
  }

  return SuccessResponse(res, { message: "Product updated successfully" }, 200);
}

// 6. Delete Product and its Images, Gallery, and Variants
export async function deleteProduct(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const deleteChildren = shouldDeleteChildren(req);

  const deletedCount = await deleteProductsWithDependencies(db, [id], deleteChildren);
  if (deletedCount === 0) throw new NotFound("Product not found");

  return SuccessResponse(res, { message: "Product deleted successfully" }, 200);
}

export async function bulkDeleteProducts(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };
  const deleteChildren = shouldDeleteChildren(req);

  const deletedCount = await deleteProductsWithDependencies(db, ids, deleteChildren);
  if (deletedCount === 0) {
    return SuccessResponse(res, { message: "No matching products found", deletedCount: 0 }, 200);
  }

  return SuccessResponse(
    res,
    {
      message: `${deletedCount} product(s) deleted successfully`,
      deletedCount,
    },
    200
  );
}

// 7. Generate Unique Random Product SKU (Admin only)
export async function generateProductSku(req: Request, res: Response) {
  const db = req.db;
  let sku = "";

  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = String(randomInt(10000000, 100000000));
    const [existing] = await db
      .select({ id: productValues.id })
      .from(productValues)
      .where(eq(productValues.sku, candidate))
      .limit(1);

    if (!existing) {
      sku = candidate;
      break;
    }
  }

  if (!sku) {
    sku = `${Date.now()}${randomInt(100, 1000)}`;
  }

  return SuccessResponse(res, { sku }, 200);
}

// 8. Download Excel Import Template (populated with live tenant Lookups)
export async function downloadProductImportTemplate(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;
  const buffer = await generateProductImportTemplateBuffer(db, lang);

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="products-import-template.xlsx"'
  );
  return res.status(200).send(buffer);
}

// 9. Bulk Import Products from Excel (.xlsx)
export async function importProductsExcel(req: Request, res: Response) {
  const db = req.db;
  if (!req.file || !req.file.buffer) {
    throw new BadRequest("Excel file (.xlsx) is required in 'file' field");
  }

  const rawMode = String(req.query.mode || req.body?.mode || "commit").toLowerCase();
  const mode = rawMode === "validate" ? "validate" : "commit";

  const result = await importProductsFromExcel(db, req.file.buffer, mode);

  if (!result.valid && mode === "commit") {
    return res.status(400).json({
      success: false,
      message: "Import failed due to validation errors. Nothing was saved.",
      data: result,
    });
  }

  return SuccessResponse(
    res,
    result,
    mode === "commit" ? 201 : 200
  );
}
