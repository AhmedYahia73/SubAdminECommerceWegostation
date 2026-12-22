"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllProducts = getAllProducts;
exports.getProductLists = getProductLists;
exports.allCategories = allCategories;
exports.getProductCategoryChildren = getProductCategoryChildren;
exports.getProductsSelection = getProductsSelection;
exports.getProductById = getProductById;
exports.createProduct = createProduct;
exports.updateProduct = updateProduct;
exports.deleteProduct = deleteProduct;
exports.bulkDeleteProducts = bulkDeleteProducts;
exports.generateProductSku = generateProductSku;
exports.downloadProductImportTemplate = downloadProductImportTemplate;
exports.importProductsExcel = importProductsExcel;
const schema_1 = require("../../models/schema");
const drizzle_orm_1 = require("drizzle-orm");
const Errors_1 = require("../../Errors");
const productLocationStockService_1 = require("../../services/pos/productLocationStockService");
const helpers_1 = require("../../services/pos/helpers");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const imageService_1 = require("../../services/imageService");
const pagination_1 = require("../../utils/pagination");
const pricing_1 = require("../../utils/pricing");
const crypto_1 = require("crypto");
const cascadeDeleteService_1 = require("../../services/cascadeDeleteService");
const productImportService_1 = require("../../services/productImportService");
function normalizeRecommendedIds(recommProductsIds) {
    const parsed = (0, localization_1.parseJsonIfNeeded)(recommProductsIds);
    if (!Array.isArray(parsed))
        return [];
    return Array.from(new Set(parsed.map((id) => String(id).trim()).filter(Boolean)));
}
function normalizeVariantValueIds(valueIds) {
    return valueIds
        .map((item) => (typeof item === "string" ? item : item.id))
        .map((id) => String(id).trim())
        .filter(Boolean);
}
async function validateRecommendedProductIds(db, recommProductsIds, excludeProductId) {
    const uniqueIds = normalizeRecommendedIds(recommProductsIds);
    if (uniqueIds.length === 0)
        return [];
    if (excludeProductId && uniqueIds.includes(excludeProductId)) {
        throw new Errors_1.BadRequest("A product cannot recommend itself");
    }
    const existing = await db
        .select({ id: schema_1.products.id })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.inArray)(schema_1.products.id, uniqueIds));
    if (existing.length !== uniqueIds.length) {
        throw new Errors_1.NotFound("One or more recommended products not found");
    }
    return uniqueIds;
}
async function loadRecommendedProductsMap(db, allIds, lang) {
    const uniqueIds = Array.from(new Set(allIds));
    if (uniqueIds.length === 0)
        return new Map();
    const rows = await db
        .select({ id: schema_1.products.id, name: schema_1.products.name })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.inArray)(schema_1.products.id, uniqueIds));
    return new Map(rows.map((r) => [r.id, { id: r.id, name: (0, localization_1.getLocalizedText)(r.name, lang) }]));
}
async function insertPriceTiers(db, productId, productValueId, tiers) {
    if (!Array.isArray(tiers) || tiers.length === 0)
        return;
    await db.insert(schema_1.productPriceTiers).values(tiers.map((t) => ({
        product_id: productId,
        product_value_id: productValueId,
        quantity: Number(t.quantity),
        price: String(t.price),
    })));
}
function groupPriceTiers(tiers) {
    const productTiersMap = new Map();
    const variantTiersMap = new Map();
    for (const t of tiers) {
        const item = { id: t.id, quantity: t.quantity, price: t.price };
        if (t.product_value_id) {
            const list = variantTiersMap.get(t.product_value_id) ?? [];
            list.push(item);
            variantTiersMap.set(t.product_value_id, list);
        }
        else {
            const list = productTiersMap.get(t.product_id) ?? [];
            list.push(item);
            productTiersMap.set(t.product_id, list);
        }
    }
    return { productTiersMap, variantTiersMap };
}
// 1. Get All Products with Localized Relations & Variants (Paginated)
async function getAllProducts(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const categoryId = typeof req.query.category_id === "string" ? req.query.category_id.trim() : "";
    const brandId = typeof req.query.brand_id === "string" ? req.query.brand_id.trim() : "";
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const conditions = [];
    if (categoryId) {
        conditions.push((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.products.category_id, categoryId), (0, drizzle_orm_1.eq)(schema_1.products.sub_category_id, categoryId)));
    }
    if (brandId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.products.brand_id, brandId));
    }
    if (search) {
        const pattern = `%${search.toLowerCase()}%`;
        conditions.push((0, drizzle_orm_1.or)((0, drizzle_orm_1.sql) `LOWER(COALESCE(CAST(JSON_EXTRACT(${schema_1.products.name}, '$.*') AS CHAR), CAST(${schema_1.products.name} AS CHAR))) LIKE ${pattern}`, (0, drizzle_orm_1.sql) `LOWER(COALESCE(CAST(JSON_EXTRACT(${schema_1.products.description}, '$.*') AS CHAR), CAST(${schema_1.products.description} AS CHAR))) LIKE ${pattern}`));
    }
    const whereCondition = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.products)
        .where(whereCondition);
    const total = Number(countResult?.total || 0);
    const allProducts = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
        description: schema_1.products.description,
        category_id: schema_1.products.category_id,
        category_name: schema_1.categories.name,
        sub_category_id: schema_1.products.sub_category_id,
        brand_id: schema_1.products.brand_id,
        brand_name: schema_1.brands.name,
        discount_id: schema_1.products.discount_id,
        discount_name: schema_1.discounts.name,
        flash_discount_id: schema_1.products.flash_discount_id,
        flash_discount_name: schema_1.flashDiscounts.name,
        tax_id: schema_1.products.tax_id,
        tax_name: schema_1.taxes.name,
        custom_label_id: schema_1.products.custom_label_id,
        custom_label_name: schema_1.customLabels.name,
        warrantly_id: schema_1.products.warrantly_id,
        warranty_text: schema_1.warranties.text,
        warrantly_note: schema_1.products.warrantly_note,
        size_chart_id: schema_1.products.size_chart_id,
        size_chart_name: schema_1.sizeCharts.name,
        today_deal: schema_1.products.today_deal,
        free_shipping: schema_1.products.free_shipping,
        shipping_days: schema_1.products.shipping_days,
        stock: schema_1.products.stock,
        price: schema_1.products.price,
        image: schema_1.products.image,
        gallery: schema_1.products.gallery,
        published: schema_1.products.published,
        seller_count: schema_1.products.seller_count,
        is_featured: schema_1.products.is_featured,
        recomm_products_ids: schema_1.products.recomm_products_ids,
        related_stock: schema_1.products.related_stock,
        stock_status: schema_1.products.stock_status,
        specific_stock: schema_1.products.specific_stock,
        code: schema_1.products.code,
        scan_code: schema_1.products.scan_code,
        unit_id: schema_1.products.unit_id,
        has_serial: schema_1.products.has_serial,
        alert_stock: schema_1.products.alert_stock,
        alert_expiry_date_by_days: schema_1.products.alert_expiry_date_by_days,
        visibility: schema_1.products.visibility,
        createdAt: schema_1.products.createdAt,
        updatedAt: schema_1.products.updatedAt,
    })
        .from(schema_1.products)
        .leftJoin(schema_1.categories, (0, drizzle_orm_1.eq)(schema_1.products.category_id, schema_1.categories.id))
        .leftJoin(schema_1.brands, (0, drizzle_orm_1.eq)(schema_1.products.brand_id, schema_1.brands.id))
        .leftJoin(schema_1.discounts, (0, drizzle_orm_1.eq)(schema_1.products.discount_id, schema_1.discounts.id))
        .leftJoin(schema_1.flashDiscounts, (0, drizzle_orm_1.eq)(schema_1.products.flash_discount_id, schema_1.flashDiscounts.id))
        .leftJoin(schema_1.taxes, (0, drizzle_orm_1.eq)(schema_1.products.tax_id, schema_1.taxes.id))
        .leftJoin(schema_1.customLabels, (0, drizzle_orm_1.eq)(schema_1.products.custom_label_id, schema_1.customLabels.id))
        .leftJoin(schema_1.warranties, (0, drizzle_orm_1.eq)(schema_1.products.warrantly_id, schema_1.warranties.id))
        .leftJoin(schema_1.sizeCharts, (0, drizzle_orm_1.eq)(schema_1.products.size_chart_id, schema_1.sizeCharts.id))
        .where(whereCondition)
        .limit(limit)
        .offset(offset);
    // Fetch all variants and recommended products for these products
    const productIds = allProducts.map((p) => p.id);
    const allRecommIds = allProducts.flatMap((p) => normalizeRecommendedIds(p.recomm_products_ids));
    const [allVariants, recommProductsMap] = await Promise.all([
        productIds.length > 0
            ? db.select().from(schema_1.productValues).where((0, drizzle_orm_1.inArray)(schema_1.productValues.product_id, productIds))
            : Promise.resolve([]),
        loadRecommendedProductsMap(db, allRecommIds, lang),
    ]);
    const formatted = allProducts.map((p) => {
        const variants = allVariants.filter((v) => v.product_id === p.id);
        const recommIds = normalizeRecommendedIds(p.recomm_products_ids);
        return {
            id: p.id,
            name: (0, localization_1.getLocalizedText)(p.name, lang),
            names: (0, localization_1.parseJsonIfNeeded)(p.name),
            description: (0, localization_1.getLocalizedText)(p.description, lang),
            descriptions: (0, localization_1.parseJsonIfNeeded)(p.description),
            category: p.category_id
                ? { id: p.category_id, name: (0, localization_1.getLocalizedText)(p.category_name, lang) }
                : null,
            sub_category: p.sub_category_id ? { id: p.sub_category_id } : null,
            brand: p.brand_id ? { id: p.brand_id, name: p.brand_name || "" } : null,
            discount: p.discount_id
                ? { id: p.discount_id, name: (0, localization_1.getLocalizedText)(p.discount_name, lang) }
                : null,
            flash_discount: p.flash_discount_id
                ? { id: p.flash_discount_id, name: (0, localization_1.getLocalizedText)(p.flash_discount_name, lang) }
                : null,
            tax: p.tax_id ? { id: p.tax_id, name: (0, localization_1.getLocalizedText)(p.tax_name, lang) } : null,
            warranty: p.warrantly_id
                ? { id: p.warrantly_id, name: (0, localization_1.getLocalizedText)(p.warranty_text, lang) }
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
                .filter((item) => Boolean(item)),
            related_stock: p.related_stock,
            stock_status: p.stock_status,
            specific_stock: p.specific_stock,
            variants,
            createdAt: p.createdAt,
            updatedAt: p.updatedAt,
        };
    });
    return (0, response_1.SuccessResponse)(res, {
        products: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 2. Relational Lists Endpoint for Creating / Editing Products
async function getProductLists(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    // Categories (top-level categories where category_id IS NULL)
    const categoriesRaw = await db
        .select({
        id: schema_1.categories.id,
        name: schema_1.categories.name,
    })
        .from(schema_1.categories)
        .where((0, drizzle_orm_1.isNull)(schema_1.categories.category_id));
    const categoriesList = categoriesRaw.map((c) => ({
        id: c.id,
        name: (0, localization_1.getLocalizedText)(c.name, lang),
    }));
    // Brands
    const brandsList = await db
        .select({ id: schema_1.brands.id, name: schema_1.brands.name })
        .from(schema_1.brands);
    // Discounts
    const discountsRaw = await db
        .select({ id: schema_1.discounts.id, name: schema_1.discounts.name })
        .from(schema_1.discounts)
        .where((0, drizzle_orm_1.eq)(schema_1.discounts.status, true));
    const discountsList = discountsRaw.map((d) => ({
        id: d.id,
        name: (0, localization_1.getLocalizedText)(d.name, lang),
    }));
    // Flash Discounts
    const flashDiscountsRaw = await db
        .select({ id: schema_1.flashDiscounts.id, name: schema_1.flashDiscounts.name })
        .from(schema_1.flashDiscounts)
        .where((0, drizzle_orm_1.eq)(schema_1.flashDiscounts.status, true));
    const flashDiscountsList = flashDiscountsRaw.map((fd) => ({
        id: fd.id,
        name: (0, localization_1.getLocalizedText)(fd.name, lang),
    }));
    // Taxes
    const taxesRaw = await db
        .select({ id: schema_1.taxes.id, name: schema_1.taxes.name })
        .from(schema_1.taxes)
        .where((0, drizzle_orm_1.eq)(schema_1.taxes.status, true));
    const taxesList = taxesRaw.map((t) => ({
        id: t.id,
        name: (0, localization_1.getLocalizedText)(t.name, lang),
    }));
    // Warranties
    const warrantiesRaw = await db
        .select({ id: schema_1.warranties.id, text: schema_1.warranties.text })
        .from(schema_1.warranties);
    const warrantiesList = warrantiesRaw.map((w) => ({
        id: w.id,
        name: (0, localization_1.getLocalizedText)(w.text, lang),
    }));
    // Custom Labels (status = true)
    const customLabelsRaw = await db
        .select({ id: schema_1.customLabels.id, name: schema_1.customLabels.name })
        .from(schema_1.customLabels)
        .where((0, drizzle_orm_1.eq)(schema_1.customLabels.status, true));
    const customLabelsList = customLabelsRaw.map((cl) => ({
        id: cl.id,
        name: (0, localization_1.getLocalizedText)(cl.name, lang),
    }));
    // Size Charts
    const sizeChartsRaw = await db
        .select({ id: schema_1.sizeCharts.id, name: schema_1.sizeCharts.name })
        .from(schema_1.sizeCharts);
    const sizeChartsList = sizeChartsRaw.map((sc) => ({
        id: sc.id,
        name: (0, localization_1.getLocalizedText)(sc.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, {
        categories: categoriesList,
        brands: brandsList,
        discounts: discountsList,
        flash_discounts: flashDiscountsList,
        taxes: taxesList,
        warranties: warrantiesList,
        custom_labels: customLabelsList,
        size_charts: sizeChartsList,
    }, 200);
}
// 2. Relational Lists Endpoint for Creating / Editing Products
async function allCategories(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const rows = await db
        .select({
        id: schema_1.categories.id,
        name: schema_1.categories.name,
        category_id: schema_1.categories.category_id,
    })
        .from(schema_1.categories);
    const allCategoriesList = rows.map((c) => ({
        id: c.id,
        name: (0, localization_1.getLocalizedText)(c.name, lang),
        category_id: c.category_id,
    }));
    return (0, response_1.SuccessResponse)(res, {
        allCategoriesList,
    }, 200);
}
// 2.0.1 Leaf Child Categories by Category ID (for Product Create/Edit Cascading Select)
async function getProductCategoryChildren(req, res) {
    const db = req.db;
    const { category_id } = req.params;
    const lang = req.query.lang;
    const allCategories = await db
        .select({
        id: schema_1.categories.id,
        name: schema_1.categories.name,
        category_id: schema_1.categories.category_id,
    })
        .from(schema_1.categories);
    const exists = allCategories.some((c) => c.id === category_id);
    if (!exists) {
        throw new Errors_1.NotFound("Category not found");
    }
    const childrenMap = new Map();
    for (const cat of allCategories) {
        if (!cat.category_id)
            continue;
        const list = childrenMap.get(cat.category_id) ?? [];
        list.push(cat);
        childrenMap.set(cat.category_id, list);
    }
    // Traverse descendants until reaching leaf categories (categories with no children)
    const leafCategories = [];
    const visited = new Set([category_id]);
    const queue = [...(childrenMap.get(category_id) ?? [])];
    while (queue.length > 0) {
        const current = queue.shift();
        if (visited.has(current.id))
            continue;
        visited.add(current.id);
        const children = childrenMap.get(current.id) ?? [];
        if (children.length === 0) {
            leafCategories.push({
                id: current.id,
                name: (0, localization_1.getLocalizedText)(current.name, lang),
            });
        }
        else {
            queue.push(...children);
        }
    }
    return (0, response_1.SuccessResponse)(res, { categories: leafCategories }, 200);
}
// 2.1 Selection List Endpoint for Products themselves
async function getProductsSelection(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const list = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
    })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.eq)(schema_1.products.published, true));
    const formatted = list.map((p) => ({
        id: p.id,
        name: (0, localization_1.getLocalizedText)(p.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { products: formatted }, 200);
}
// 3. Get Product By ID
async function getProductById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = req.query.lang;
    const row = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
        description: schema_1.products.description,
        category_id: schema_1.products.category_id,
        category_name: schema_1.categories.name,
        sub_category_id: schema_1.products.sub_category_id,
        brand_id: schema_1.products.brand_id,
        brand_name: schema_1.brands.name,
        discount_id: schema_1.products.discount_id,
        discount_name: schema_1.discounts.name,
        flash_discount_id: schema_1.products.flash_discount_id,
        flash_discount_name: schema_1.flashDiscounts.name,
        tax_id: schema_1.products.tax_id,
        tax_name: schema_1.taxes.name,
        custom_label_id: schema_1.products.custom_label_id,
        custom_label_name: schema_1.customLabels.name,
        warrantly_id: schema_1.products.warrantly_id,
        warranty_text: schema_1.warranties.text,
        warrantly_note: schema_1.products.warrantly_note,
        size_chart_id: schema_1.products.size_chart_id,
        size_chart_name: schema_1.sizeCharts.name,
        today_deal: schema_1.products.today_deal,
        free_shipping: schema_1.products.free_shipping,
        shipping_days: schema_1.products.shipping_days,
        stock: schema_1.products.stock,
        price: schema_1.products.price,
        image: schema_1.products.image,
        gallery: schema_1.products.gallery,
        published: schema_1.products.published,
        seller_count: schema_1.products.seller_count,
        is_featured: schema_1.products.is_featured,
        recomm_products_ids: schema_1.products.recomm_products_ids,
        related_stock: schema_1.products.related_stock,
        stock_status: schema_1.products.stock_status,
        specific_stock: schema_1.products.specific_stock,
        code: schema_1.products.code,
        scan_code: schema_1.products.scan_code,
        unit_id: schema_1.products.unit_id,
        has_serial: schema_1.products.has_serial,
        alert_stock: schema_1.products.alert_stock,
        alert_expiry_date_by_days: schema_1.products.alert_expiry_date_by_days,
        visibility: schema_1.products.visibility,
        createdAt: schema_1.products.createdAt,
        updatedAt: schema_1.products.updatedAt,
    })
        .from(schema_1.products)
        .leftJoin(schema_1.categories, (0, drizzle_orm_1.eq)(schema_1.products.category_id, schema_1.categories.id))
        .leftJoin(schema_1.brands, (0, drizzle_orm_1.eq)(schema_1.products.brand_id, schema_1.brands.id))
        .leftJoin(schema_1.discounts, (0, drizzle_orm_1.eq)(schema_1.products.discount_id, schema_1.discounts.id))
        .leftJoin(schema_1.flashDiscounts, (0, drizzle_orm_1.eq)(schema_1.products.flash_discount_id, schema_1.flashDiscounts.id))
        .leftJoin(schema_1.taxes, (0, drizzle_orm_1.eq)(schema_1.products.tax_id, schema_1.taxes.id))
        .leftJoin(schema_1.customLabels, (0, drizzle_orm_1.eq)(schema_1.products.custom_label_id, schema_1.customLabels.id))
        .leftJoin(schema_1.warranties, (0, drizzle_orm_1.eq)(schema_1.products.warrantly_id, schema_1.warranties.id))
        .leftJoin(schema_1.sizeCharts, (0, drizzle_orm_1.eq)(schema_1.products.size_chart_id, schema_1.sizeCharts.id))
        .where((0, drizzle_orm_1.eq)(schema_1.products.id, id))
        .limit(1);
    if (!row[0])
        throw new Errors_1.NotFound("Product not found");
    const p = row[0];
    const recommIds = normalizeRecommendedIds(p.recomm_products_ids);
    const [variants, allTiers, recommProductsMap, locationStocks] = await Promise.all([
        db.select().from(schema_1.productValues).where((0, drizzle_orm_1.eq)(schema_1.productValues.product_id, id)),
        db
            .select()
            .from(schema_1.productPriceTiers)
            .where((0, drizzle_orm_1.eq)(schema_1.productPriceTiers.product_id, id))
            .orderBy((0, drizzle_orm_1.asc)(schema_1.productPriceTiers.quantity)),
        loadRecommendedProductsMap(db, recommIds, lang),
        (0, productLocationStockService_1.getProductLocationStocks)(db, id),
    ]);
    const { productTiersMap, variantTiersMap } = groupPriceTiers(allTiers);
    // Load all value names for variants
    const allValueIds = Array.from(new Set(variants.flatMap((v) => (0, pricing_1.parseValueIds)(v.value_ids))));
    const valueNames = allValueIds.length > 0
        ? await db
            .select({
            id: schema_1.values.id,
            name: schema_1.values.name,
        })
            .from(schema_1.values)
            .where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValueIds))
        : [];
    const valueMap = new Map(valueNames.map((v) => [
        v.id,
        {
            id: v.id,
            name: (0, localization_1.getLocalizedText)(v.name, lang),
        },
    ]));
    const formattedVariants = variants.map((v) => {
        const valueIds = (0, pricing_1.parseValueIds)(v.value_ids);
        return {
            ...v,
            value_ids: valueIds.map((vid) => valueMap.get(vid)).filter(Boolean),
            price_tiers: variantTiersMap.get(v.id) ?? [],
        };
    });
    const product = {
        id: p.id,
        name: (0, localization_1.getLocalizedText)(p.name, lang),
        names: (0, localization_1.parseJsonIfNeeded)(p.name),
        description: (0, localization_1.getLocalizedText)(p.description, lang),
        descriptions: (0, localization_1.parseJsonIfNeeded)(p.description),
        category: p.category_id
            ? { id: p.category_id, name: (0, localization_1.getLocalizedText)(p.category_name, lang) }
            : null,
        sub_category: p.sub_category_id ? { id: p.sub_category_id } : null,
        brand: p.brand_id ? { id: p.brand_id, name: p.brand_name || "" } : null,
        discount: p.discount_id
            ? { id: p.discount_id, name: (0, localization_1.getLocalizedText)(p.discount_name, lang) }
            : null,
        flash_discount: p.flash_discount_id
            ? { id: p.flash_discount_id, name: (0, localization_1.getLocalizedText)(p.flash_discount_name, lang) }
            : null,
        tax: p.tax_id ? { id: p.tax_id, name: (0, localization_1.getLocalizedText)(p.tax_name, lang) } : null,
        custom_label: p.custom_label_id
            ? { id: p.custom_label_id, name: (0, localization_1.getLocalizedText)(p.custom_label_name, lang) }
            : null,
        warranty: p.warrantly_id
            ? { id: p.warrantly_id, name: (0, localization_1.getLocalizedText)(p.warranty_text, lang) }
            : null,
        warrantly_note: p.warrantly_note,
        size_chart: p.size_chart_id
            ? { id: p.size_chart_id, name: (0, localization_1.getLocalizedText)(p.size_chart_name, lang) }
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
            .filter((item) => Boolean(item)),
        related_stock: p.related_stock,
        stock_status: p.stock_status,
        specific_stock: p.specific_stock,
        code: p.code ?? null,
        scanCode: p.scan_code ?? null,
        unitId: p.unit_id ?? null,
        hasSerial: Boolean(p.has_serial),
        alertStock: (0, helpers_1.toNum)(p.alert_stock, 0),
        alertExpiryDateByDays: p.alert_expiry_date_by_days ?? null,
        visibility: p.visibility,
        branchQuantity: locationStocks.branchQuantity,
        warehouseStock: locationStocks.warehouseStock,
        price_tiers: productTiersMap.get(p.id) ?? [],
        variants: formattedVariants,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
    };
    return (0, response_1.SuccessResponse)(res, { product }, 200);
}
// 4. Create Product with Images, Gallery, and Variants
async function createProduct(req, res) {
    const db = req.db;
    const { name, description, category_id, sub_category_id, brand_id, discount_id, flash_discount_id, tax_id, custom_label_id, warrantly_id, warrantly_note, size_chart_id, today_deal, free_shipping, shipping_days, stock, price, published, is_featured, recomm_products_ids, related_stock, stock_status, specific_stock, code, scanCode, unitId, hasSerial, alertStock, alertExpiryDateByDays, visibility, image, gallery, price_tiers, product_values, } = req.body;
    // Validate Category
    const catExists = await db.select({ id: schema_1.categories.id }).from(schema_1.categories).where((0, drizzle_orm_1.eq)(schema_1.categories.id, category_id)).limit(1);
    if (!catExists[0])
        throw new Errors_1.NotFound("Category not found");
    // Validate Recommended Products if provided
    const validatedRecommIds = await validateRecommendedProductIds(db, recomm_products_ids);
    // 1. Upload Main Image
    const mainImageUrl = await (0, imageService_1.uploadImage)(req, image, "uploads");
    // 2. Upload Gallery Images
    let galleryUrls = [];
    if (Array.isArray(gallery) && gallery.length > 0) {
        galleryUrls = await Promise.all(gallery.map(async (img) => {
            if (img.startsWith("http"))
                return img;
            return await (0, imageService_1.uploadImage)(req, img, "uploads");
        }));
    }
    const productId = (0, crypto_1.randomUUID)();
    // 3. Insert Product
    await db.insert(schema_1.products).values({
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
        alert_stock: alertStock !== undefined ? (0, helpers_1.toDecimalStr)(Number(alertStock), 3) : "0.000",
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
            let variantImageUrl = null;
            if (v.image) {
                variantImageUrl = v.image.startsWith("http")
                    ? v.image
                    : await (0, imageService_1.uploadImage)(req, v.image, "uploads");
            }
            const variantId = (0, crypto_1.randomUUID)();
            await db.insert(schema_1.productValues).values({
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
    return (0, response_1.SuccessResponse)(res, { message: "Product created successfully", id: productId }, 201);
}
// 5. Update Product with Images, Gallery, and Variants
async function updateProduct(req, res) {
    const db = req.db;
    const { id } = req.params;
    const { name, description, category_id, sub_category_id, brand_id, discount_id, flash_discount_id, tax_id, custom_label_id, warrantly_id, warrantly_note, size_chart_id, today_deal, free_shipping, shipping_days, stock, price, published, is_featured, recomm_products_ids, related_stock, stock_status, specific_stock, code, scanCode, unitId, hasSerial, alertStock, alertExpiryDateByDays, visibility, image, gallery, price_tiers, product_values, } = req.body;
    const existing = await db.select().from(schema_1.products).where((0, drizzle_orm_1.eq)(schema_1.products.id, id)).limit(1);
    if (!existing[0])
        throw new Errors_1.NotFound("Product not found");
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (description !== undefined)
        updateData.description = description;
    if (category_id !== undefined)
        updateData.category_id = category_id;
    if (sub_category_id !== undefined)
        updateData.sub_category_id = sub_category_id;
    if (brand_id !== undefined)
        updateData.brand_id = brand_id;
    if (discount_id !== undefined)
        updateData.discount_id = discount_id;
    if (flash_discount_id !== undefined)
        updateData.flash_discount_id = flash_discount_id;
    if (tax_id !== undefined)
        updateData.tax_id = tax_id;
    if (custom_label_id !== undefined)
        updateData.custom_label_id = custom_label_id;
    if (warrantly_id !== undefined)
        updateData.warrantly_id = warrantly_id;
    if (warrantly_note !== undefined)
        updateData.warrantly_note = warrantly_note;
    if (size_chart_id !== undefined)
        updateData.size_chart_id = size_chart_id;
    if (today_deal !== undefined)
        updateData.today_deal = today_deal;
    if (free_shipping !== undefined)
        updateData.free_shipping = free_shipping;
    if (shipping_days !== undefined)
        updateData.shipping_days = shipping_days;
    if (stock !== undefined)
        updateData.stock = Number(stock);
    if (price !== undefined)
        updateData.price = String(price);
    if (published !== undefined)
        updateData.published = published;
    if (is_featured !== undefined)
        updateData.is_featured = Boolean(is_featured);
    if (recomm_products_ids !== undefined) {
        updateData.recomm_products_ids = await validateRecommendedProductIds(db, recomm_products_ids, id);
    }
    if (related_stock !== undefined)
        updateData.related_stock = Boolean(related_stock);
    if (stock_status !== undefined) {
        updateData.stock_status = stock_status;
        updateData.specific_stock = stock_status === "specific" ? Number(specific_stock) : null;
    }
    else if (specific_stock !== undefined) {
        updateData.specific_stock = specific_stock !== null ? Number(specific_stock) : null;
    }
    if (code !== undefined)
        updateData.code = code ?? null;
    if (scanCode !== undefined)
        updateData.scan_code = scanCode ?? null;
    if (unitId !== undefined)
        updateData.unit_id = unitId ?? null;
    if (alertStock !== undefined)
        updateData.alert_stock = (0, helpers_1.toDecimalStr)(Number(alertStock), 3);
    if (alertExpiryDateByDays !== undefined) {
        updateData.alert_expiry_date_by_days = alertExpiryDateByDays ?? null;
    }
    if (visibility !== undefined)
        updateData.visibility = visibility;
    if (hasSerial !== undefined) {
        const nextHasSerial = Boolean(hasSerial);
        if (existing[0].has_serial && !nextHasSerial) {
            const stillInStock = await (0, productLocationStockService_1.hasActiveSerials)(db, id);
            if (stillInStock) {
                throw new Errors_1.ConflictError("Cannot disable hasSerial while serials are still in stock");
            }
        }
        updateData.has_serial = nextHasSerial;
    }
    // 1. Update Main Image if provided
    if (image !== undefined && image !== existing[0].image) {
        if (image.startsWith("http")) {
            updateData.image = image;
        }
        else {
            updateData.image = await (0, imageService_1.updateImage)(req, image, "uploads", existing[0].image);
        }
    }
    // 2. Update Gallery if provided
    if (gallery !== undefined) {
        const oldGallery = existing[0].gallery || [];
        const newGalleryList = Array.isArray(gallery) ? gallery : [];
        // Delete photos removed from old gallery
        for (const oldUrl of oldGallery) {
            if (!newGalleryList.includes(oldUrl)) {
                await (0, imageService_1.deleteImage)(oldUrl);
            }
        }
        // Upload any new base64 photos in new gallery
        const resolvedGalleryUrls = await Promise.all(newGalleryList.map(async (img) => {
            if (img.startsWith("http"))
                return img;
            return await (0, imageService_1.uploadImage)(req, img, "uploads");
        }));
        updateData.gallery = resolvedGalleryUrls;
    }
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.products).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.products.id, id));
    }
    // 2b. Update Product-Level Price Tiers if provided
    if (price_tiers !== undefined) {
        await db
            .delete(schema_1.productPriceTiers)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productPriceTiers.product_id, id), (0, drizzle_orm_1.isNull)(schema_1.productPriceTiers.product_value_id)));
        await insertPriceTiers(db, id, null, price_tiers);
    }
    // 3. Update Variants if provided
    if (Array.isArray(product_values)) {
        const oldVariants = await db
            .select()
            .from(schema_1.productValues)
            .where((0, drizzle_orm_1.eq)(schema_1.productValues.product_id, id));
        // Delete old variant images that are not retained
        const keepImageUrls = product_values
            .map((v) => v.image)
            .filter((img) => img && img.startsWith("http"));
        for (const oldV of oldVariants) {
            if (oldV.image && !keepImageUrls.includes(oldV.image)) {
                await (0, imageService_1.deleteImage)(oldV.image);
            }
        }
        // Clear existing variants (cascades variant price_tiers) and insert updated list
        await db.delete(schema_1.productValues).where((0, drizzle_orm_1.eq)(schema_1.productValues.product_id, id));
        for (const v of product_values) {
            let variantImageUrl = null;
            if (v.image) {
                variantImageUrl = v.image.startsWith("http")
                    ? v.image
                    : await (0, imageService_1.uploadImage)(req, v.image, "uploads");
            }
            const variantId = (0, crypto_1.randomUUID)();
            await db.insert(schema_1.productValues).values({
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
    return (0, response_1.SuccessResponse)(res, { message: "Product updated successfully" }, 200);
}
// 6. Delete Product and its Images, Gallery, and Variants
async function deleteProduct(req, res) {
    const db = req.db;
    const { id } = req.params;
    const deleteChildren = (0, cascadeDeleteService_1.shouldDeleteChildren)(req);
    const deletedCount = await (0, cascadeDeleteService_1.deleteProductsWithDependencies)(db, [id], deleteChildren);
    if (deletedCount === 0)
        throw new Errors_1.NotFound("Product not found");
    return (0, response_1.SuccessResponse)(res, { message: "Product deleted successfully" }, 200);
}
async function bulkDeleteProducts(req, res) {
    const db = req.db;
    const { ids } = req.body;
    const deleteChildren = (0, cascadeDeleteService_1.shouldDeleteChildren)(req);
    const deletedCount = await (0, cascadeDeleteService_1.deleteProductsWithDependencies)(db, ids, deleteChildren);
    if (deletedCount === 0) {
        return (0, response_1.SuccessResponse)(res, { message: "No matching products found", deletedCount: 0 }, 200);
    }
    return (0, response_1.SuccessResponse)(res, {
        message: `${deletedCount} product(s) deleted successfully`,
        deletedCount,
    }, 200);
}
// 7. Generate Unique Random Product SKU (Admin only)
async function generateProductSku(req, res) {
    const db = req.db;
    let sku = "";
    for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = String((0, crypto_1.randomInt)(10000000, 100000000));
        const [existing] = await db
            .select({ id: schema_1.productValues.id })
            .from(schema_1.productValues)
            .where((0, drizzle_orm_1.eq)(schema_1.productValues.sku, candidate))
            .limit(1);
        if (!existing) {
            sku = candidate;
            break;
        }
    }
    if (!sku) {
        sku = `${Date.now()}${(0, crypto_1.randomInt)(100, 1000)}`;
    }
    return (0, response_1.SuccessResponse)(res, { sku }, 200);
}
// 8. Download Excel Import Template (populated with live tenant Lookups)
async function downloadProductImportTemplate(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const buffer = await (0, productImportService_1.generateProductImportTemplateBuffer)(db, lang);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="products-import-template.xlsx"');
    return res.status(200).send(buffer);
}
// 9. Bulk Import Products from Excel (.xlsx)
async function importProductsExcel(req, res) {
    const db = req.db;
    if (!req.file || !req.file.buffer) {
        throw new Errors_1.BadRequest("Excel file (.xlsx) is required in 'file' field");
    }
    const rawMode = String(req.query.mode || req.body?.mode || "commit").toLowerCase();
    const mode = rawMode === "validate" ? "validate" : "commit";
    const result = await (0, productImportService_1.importProductsFromExcel)(db, req.file.buffer, mode);
    if (!result.valid && mode === "commit") {
        return res.status(400).json({
            success: false,
            message: "Import failed due to validation errors. Nothing was saved.",
            data: result,
        });
    }
    return (0, response_1.SuccessResponse)(res, result, mode === "commit" ? 201 : 200);
}
