"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserBundleById = exports.getUserBundles = void 0;
exports.getUserProducts = getUserProducts;
exports.getUserDiscountedProducts = getUserDiscountedProducts;
exports.getUserProductsByDiscount = getUserProductsByDiscount;
exports.getUserFlashDiscountProducts = getUserFlashDiscountProducts;
exports.getUserProductById = getUserProductById;
exports.getPublicProducts = getPublicProducts;
exports.getUserProductVariant = getUserProductVariant;
exports.getUserProductsByBrand = getUserProductsByBrand;
exports.getUserProductUpsaling = getUserProductUpsaling;
exports.getUserBestSellerProducts = getUserBestSellerProducts;
exports.getUserFeaturedProducts = getUserFeaturedProducts;
exports.reviewUserProduct = reviewUserProduct;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pagination_1 = require("../../utils/pagination");
const search_1 = require("../../utils/search");
function buildProductSearchCondition(search, extraColumns = {}) {
    if (!search)
        return undefined;
    const jsonCond = (0, search_1.buildJsonSearchCondition)([schema_1.products.name, schema_1.products.description, ...(extraColumns.json ?? [])], search);
    const textCond = (0, search_1.buildTextSearchCondition)([schema_1.products.code, schema_1.products.scan_code, ...(extraColumns.text ?? [])], search);
    return (0, drizzle_orm_1.or)(jsonCond, textCond);
}
const pricing_1 = require("../../utils/pricing");
const sizeChartService_1 = require("../../services/sizeChartService");
function resolveVisibleStock(stock, stockStatus, specificStock) {
    if (stockStatus === "hide")
        return undefined;
    if (stockStatus === "specific") {
        return specificStock !== null && specificStock <= stock ? specificStock : stock;
    }
    return stock;
}
async function loadCustomLabelsMap(db, rows) {
    const customLabelIds = Array.from(new Set(rows.map((r) => r.custom_label_id).filter((id) => Boolean(id))));
    if (customLabelIds.length === 0)
        return new Map();
    const labelRows = await db
        .select({ id: schema_1.customLabels.id, name: schema_1.customLabels.name })
        .from(schema_1.customLabels)
        .where((0, drizzle_orm_1.inArray)(schema_1.customLabels.id, customLabelIds));
    return new Map(labelRows.map((l) => [l.id, l.name]));
}
async function isReviewActive(db) {
    const [settingRow] = await db
        .select({ review_active: schema_1.settings.review_active })
        .from(schema_1.settings)
        .limit(1);
    return Boolean(settingRow?.review_active);
}
async function loadProductRatingsMap(db, productIds) {
    const ratingMap = new Map();
    if (productIds.length === 0)
        return ratingMap;
    const ratingRows = await db
        .select({
        product_id: schema_1.customerReviews.product_id,
        total_rate: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.customerReviews.rate}), 0)`,
        review_count: (0, drizzle_orm_1.sql) `COUNT(${schema_1.customerReviews.id})`,
    })
        .from(schema_1.customerReviews)
        .where((0, drizzle_orm_1.inArray)(schema_1.customerReviews.product_id, productIds))
        .groupBy(schema_1.customerReviews.product_id);
    for (const row of ratingRows) {
        const count = Number(row.review_count || 0);
        const sum = Number(row.total_rate || 0);
        ratingMap.set(row.product_id, count > 0 ? Number((sum / count).toFixed(2)) : 0);
    }
    return ratingMap;
}
async function hasCustomerReviewedProduct(db, customerId, productId) {
    const [existing] = await db
        .select({ id: schema_1.customerReviews.id })
        .from(schema_1.customerReviews)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customerReviews.product_id, productId), (0, drizzle_orm_1.eq)(schema_1.customerReviews.customer_id, customerId)))
        .limit(1);
    return Boolean(existing);
}
async function hasDeliveredOrderWithProduct(db, customerId, productId) {
    const [deliveredOrder] = await db
        .select({ id: schema_1.orders.id })
        .from(schema_1.orders)
        .innerJoin(schema_1.orderItems, (0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, schema_1.orders.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.customer_id, customerId), (0, drizzle_orm_1.eq)(schema_1.orders.status, "delivered"), (0, drizzle_orm_1.eq)(schema_1.orderItems.product_id, productId)))
        .limit(1);
    return Boolean(deliveredOrder);
}
async function formatProductCards(db, rows, lang, now = new Date()) {
    const [{ taxMap, discountMap, flashDiscountMap }, reviewActive, customLabelMap] = await Promise.all([
        (0, pricing_1.loadPricingMapsForProducts)(db, rows),
        isReviewActive(db),
        loadCustomLabelsMap(db, rows),
    ]);
    const ratingMap = reviewActive
        ? await loadProductRatingsMap(db, rows.map((r) => r.id))
        : null;
    return rows.map((p) => {
        const pricing = (0, pricing_1.calculateProductPricing)(p.price, p.tax_id ? taxMap.get(p.tax_id) : null, p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null, p.discount_id ? discountMap.get(p.discount_id) : null, now);
        const visibleStock = resolveVisibleStock(p.stock, p.stock_status, p.specific_stock);
        return {
            id: p.id,
            name: (0, localization_1.getLocalizedText)(p.name, lang),
            image: p.image,
            custom_label: p.custom_label_id && customLabelMap.has(p.custom_label_id)
                ? (0, localization_1.getLocalizedText)(customLabelMap.get(p.custom_label_id), lang)
                : null,
            ...(visibleStock !== undefined ? { stock: visibleStock } : {}),
            ...(reviewActive ? { rate: ratingMap?.get(p.id) ?? 0 } : {}),
            ...pricing,
        };
    });
}
const productCardSelectFields = {
    id: schema_1.products.id,
    name: schema_1.products.name,
    image: schema_1.products.image,
    price: schema_1.products.price,
    stock: schema_1.products.stock,
    stock_status: schema_1.products.stock_status,
    specific_stock: schema_1.products.specific_stock,
    tax_id: schema_1.products.tax_id,
    discount_id: schema_1.products.discount_id,
    flash_discount_id: schema_1.products.flash_discount_id,
    custom_label_id: schema_1.products.custom_label_id,
};
// 1. Products (optionally filtered by category_id and search, paginated)
async function getUserProducts(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const categoryId = req.query.category_id;
    const search = (0, search_1.extractSearchTerm)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const conditions = [
        (0, drizzle_orm_1.eq)(schema_1.products.published, true),
        (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"]),
    ];
    if (categoryId) {
        conditions.push((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.products.category_id, categoryId), (0, drizzle_orm_1.eq)(schema_1.products.sub_category_id, categoryId)));
    }
    const searchCondition = buildProductSearchCondition(search);
    if (searchCondition) {
        conditions.push(searchCondition);
    }
    const whereClause = (0, drizzle_orm_1.and)(...conditions);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.products)
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select(productCardSelectFields)
        .from(schema_1.products)
        .where(whereClause)
        .limit(limit)
        .offset(offset);
    const formatted = await formatProductCards(db, rows, lang);
    return (0, response_1.SuccessResponse)(res, {
        products: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
async function fetchDiscountedProducts(db, options) {
    const { page, limit, offset, lang, discountId } = options;
    const now = new Date();
    const conditions = [
        (0, drizzle_orm_1.eq)(schema_1.products.published, true),
        (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"]),
        (0, drizzle_orm_1.isNotNull)(schema_1.products.discount_id),
        (0, drizzle_orm_1.eq)(schema_1.discounts.status, true),
        // Exclude products that currently have an active flash discount
        (0, drizzle_orm_1.or)((0, drizzle_orm_1.isNull)(schema_1.products.flash_discount_id), (0, drizzle_orm_1.isNull)(schema_1.flashDiscounts.id), (0, drizzle_orm_1.eq)(schema_1.flashDiscounts.status, false), (0, drizzle_orm_1.gt)(schema_1.flashDiscounts.start_date, now), (0, drizzle_orm_1.lt)(schema_1.flashDiscounts.end_date, now)),
    ];
    if (discountId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.products.discount_id, discountId));
    }
    const whereClause = (0, drizzle_orm_1.and)(...conditions);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.products)
        .innerJoin(schema_1.discounts, (0, drizzle_orm_1.eq)(schema_1.products.discount_id, schema_1.discounts.id))
        .leftJoin(schema_1.flashDiscounts, (0, drizzle_orm_1.eq)(schema_1.products.flash_discount_id, schema_1.flashDiscounts.id))
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
        image: schema_1.products.image,
        price: schema_1.products.price,
        stock: schema_1.products.stock,
        stock_status: schema_1.products.stock_status,
        specific_stock: schema_1.products.specific_stock,
        tax_id: schema_1.products.tax_id,
        discount_id: schema_1.products.discount_id,
        flash_discount_id: schema_1.products.flash_discount_id,
        custom_label_id: schema_1.products.custom_label_id,
    })
        .from(schema_1.products)
        .innerJoin(schema_1.discounts, (0, drizzle_orm_1.eq)(schema_1.products.discount_id, schema_1.discounts.id))
        .leftJoin(schema_1.flashDiscounts, (0, drizzle_orm_1.eq)(schema_1.products.flash_discount_id, schema_1.flashDiscounts.id))
        .where(whereClause)
        .limit(limit)
        .offset(offset);
    const formatted = await formatProductCards(db, rows, lang, now);
    return {
        products: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    };
}
// 2. Products with active discount (excluding products with active flash discount, paginated)
async function getUserDiscountedProducts(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const result = await fetchDiscountedProducts(db, { page, limit, offset, lang });
    return (0, response_1.SuccessResponse)(res, result, 200);
}
// 2b. Products by specific discount_id (active discount, excluding active flash discount, paginated)
async function getUserProductsByDiscount(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { discount_id } = req.params;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const result = await fetchDiscountedProducts(db, {
        page,
        limit,
        offset,
        lang,
        discountId: discount_id,
    });
    return (0, response_1.SuccessResponse)(res, result, 200);
}
// 3. Products with active flash discount (flash_discount_id IS NOT NULL, status = true, now between start_date & end_date, paginated)
async function getUserFlashDiscountProducts(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const search = (0, search_1.extractSearchTerm)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const now = new Date();
    const conditions = [
        (0, drizzle_orm_1.eq)(schema_1.products.published, true),
        (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"]),
        (0, drizzle_orm_1.isNotNull)(schema_1.products.flash_discount_id),
        (0, drizzle_orm_1.eq)(schema_1.flashDiscounts.status, true),
        (0, drizzle_orm_1.lte)(schema_1.flashDiscounts.start_date, now),
        (0, drizzle_orm_1.gte)(schema_1.flashDiscounts.end_date, now),
    ];
    const searchCondition = buildProductSearchCondition(search, {
        json: [schema_1.flashDiscounts.name],
    });
    if (searchCondition) {
        conditions.push(searchCondition);
    }
    const whereClause = (0, drizzle_orm_1.and)(...conditions);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.products)
        .innerJoin(schema_1.flashDiscounts, (0, drizzle_orm_1.eq)(schema_1.products.flash_discount_id, schema_1.flashDiscounts.id))
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
        image: schema_1.products.image,
        price: schema_1.products.price,
        stock: schema_1.products.stock,
        stock_status: schema_1.products.stock_status,
        specific_stock: schema_1.products.specific_stock,
        tax_id: schema_1.products.tax_id,
        discount_id: schema_1.products.discount_id,
        flash_discount_id: schema_1.products.flash_discount_id,
        custom_label_id: schema_1.products.custom_label_id,
    })
        .from(schema_1.products)
        .innerJoin(schema_1.flashDiscounts, (0, drizzle_orm_1.eq)(schema_1.products.flash_discount_id, schema_1.flashDiscounts.id))
        .where(whereClause)
        .limit(limit)
        .offset(offset);
    const formatted = await formatProductCards(db, rows, lang, now);
    return (0, response_1.SuccessResponse)(res, {
        products: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
async function buildProductDetailsList(db, productRows, lang, customerId) {
    if (productRows.length === 0)
        return [];
    const productIds = productRows.map((p) => p.id);
    const [{ taxMap, discountMap, flashDiscountMap }, joinedRows, reviewActive, customLabelMap] = await Promise.all([
        (0, pricing_1.loadPricingMapsForProducts)(db, productRows),
        db
            .select({
            product_id: schema_1.productAttributes.product_id,
            attribute_id: schema_1.attributes.id,
            attribute_name: schema_1.attributes.name,
            value_id: schema_1.values.id,
            value_name: schema_1.values.name,
            value_code: schema_1.values.value,
        })
            .from(schema_1.productAttributes)
            .innerJoin(schema_1.attributes, (0, drizzle_orm_1.eq)(schema_1.productAttributes.attribute_id, schema_1.attributes.id))
            .leftJoin(schema_1.values, (0, drizzle_orm_1.eq)(schema_1.values.attribute_id, schema_1.attributes.id))
            .where((0, drizzle_orm_1.inArray)(schema_1.productAttributes.product_id, productIds)),
        isReviewActive(db),
        loadCustomLabelsMap(db, productRows.map((r) => ({ custom_label_id: r.custom_label_id ?? null }))),
    ]);
    const ratingMap = reviewActive ? await loadProductRatingsMap(db, productIds) : null;
    const productAttrMap = new Map();
    for (const row of joinedRows) {
        if (!productAttrMap.has(row.product_id)) {
            productAttrMap.set(row.product_id, new Map());
        }
        const attrMap = productAttrMap.get(row.product_id);
        if (!attrMap.has(row.attribute_id)) {
            attrMap.set(row.attribute_id, {
                id: row.attribute_id,
                name: (0, localization_1.getLocalizedText)(row.attribute_name, lang),
                values: [],
            });
        }
        if (row.value_id) {
            attrMap.get(row.attribute_id).values.push({
                id: row.value_id,
                name: (0, localization_1.getLocalizedText)(row.value_name, lang),
            });
        }
    }
    return Promise.all(productRows.map(async (p) => {
        const pricing = (0, pricing_1.calculateProductPricing)(p.price, p.tax_id ? taxMap.get(p.tax_id) : null, p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null, p.discount_id ? discountMap.get(p.discount_id) : null);
        const galleryRaw = (0, localization_1.parseJsonIfNeeded)(p.gallery);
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
            name: (0, localization_1.getLocalizedText)(p.name, lang),
            image: p.image,
            custom_label: p.custom_label_id && customLabelMap.has(p.custom_label_id)
                ? (0, localization_1.getLocalizedText)(customLabelMap.get(p.custom_label_id), lang)
                : null,
            gallery: Array.isArray(galleryRaw) ? galleryRaw : [],
            ...(visibleStock !== undefined ? { stock: visibleStock } : {}),
            ...(reviewActive ? { rate: ratingMap?.get(p.id) ?? 0 } : {}),
            can_review: canReview,
            ...pricing,
            attributes: Array.from(productAttrMap.get(p.id)?.values() ?? []),
        };
    }));
}
// 4. Product Details by ID with joined productAttributes -> attributes (id, name) -> values (id, name) & pricing
async function getUserProductById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = (0, localization_1.extractLang)(req);
    const [p] = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
        description: schema_1.products.description,
        category_id: schema_1.products.category_id,
        sub_category_id: schema_1.products.sub_category_id,
        size_chart_id: schema_1.products.size_chart_id,
        image: schema_1.products.image,
        price: schema_1.products.price,
        stock: schema_1.products.stock,
        stock_status: schema_1.products.stock_status,
        specific_stock: schema_1.products.specific_stock,
        gallery: schema_1.products.gallery,
        tax_id: schema_1.products.tax_id,
        discount_id: schema_1.products.discount_id,
        flash_discount_id: schema_1.products.flash_discount_id,
        warrantly_note: schema_1.products.warrantly_note,
        warranty_id: schema_1.warranties.id,
        warranty_text: schema_1.warranties.text,
        warranty_period: schema_1.warranties.period,
        warranty_logo: schema_1.warranties.logo,
        custom_label_name: schema_1.customLabels.name,
    })
        .from(schema_1.products)
        .leftJoin(schema_1.warranties, (0, drizzle_orm_1.eq)(schema_1.products.warrantly_id, schema_1.warranties.id))
        .leftJoin(schema_1.customLabels, (0, drizzle_orm_1.eq)(schema_1.products.custom_label_id, schema_1.customLabels.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, id), (0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"])))
        .limit(1);
    if (!p)
        throw new Errors_1.NotFound("Product not found");
    const [{ taxMap, discountMap, flashDiscountMap }, variantRows, tierRows] = await Promise.all([
        (0, pricing_1.loadPricingMapsForProducts)(db, [p]),
        db.select().from(schema_1.productValues).where((0, drizzle_orm_1.eq)(schema_1.productValues.product_id, id)),
        db
            .select()
            .from(schema_1.productPriceTiers)
            .where((0, drizzle_orm_1.eq)(schema_1.productPriceTiers.product_id, id))
            .orderBy((0, drizzle_orm_1.asc)(schema_1.productPriceTiers.quantity)),
    ]);
    const taxRule = p.tax_id ? taxMap.get(p.tax_id) : null;
    const flashRule = p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null;
    const discountRule = p.discount_id ? discountMap.get(p.discount_id) : null;
    const pricing = (0, pricing_1.calculateProductPricing)(p.price, taxRule, flashRule, discountRule);
    const productPriceTiersFormatted = tierRows
        .filter((t) => !t.product_value_id)
        .map((t) => ({
        id: t.id,
        quantity: t.quantity,
        ...(0, pricing_1.calculateProductPricing)(t.price, taxRule, flashRule, discountRule),
    }));
    const variantTiersMap = new Map();
    for (const t of tierRows) {
        if (!t.product_value_id)
            continue;
        const list = variantTiersMap.get(t.product_value_id) ?? [];
        list.push({
            id: t.id,
            quantity: t.quantity,
            ...(0, pricing_1.calculateProductPricing)(t.price, taxRule, flashRule, discountRule),
        });
        variantTiersMap.set(t.product_value_id, list);
    }
    // Load all value & attribute details strictly for values present in variants
    const allValueIds = Array.from(new Set(variantRows.flatMap((v) => (0, pricing_1.parseValueIds)(v.value_ids))));
    const valueRows = allValueIds.length > 0
        ? await db
            .select({
            id: schema_1.values.id,
            name: schema_1.values.name,
            value: schema_1.values.value,
            attribute_id: schema_1.attributes.id,
            attribute_name: schema_1.attributes.name,
        })
            .from(schema_1.values)
            .innerJoin(schema_1.attributes, (0, drizzle_orm_1.eq)(schema_1.values.attribute_id, schema_1.attributes.id))
            .where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValueIds))
        : [];
    const valueMap = new Map(valueRows.map((v) => [
        v.id,
        {
            id: v.id,
            name: (0, localization_1.getLocalizedText)(v.name, lang),
        },
    ]));
    const formattedVariants = variantRows.map((v) => {
        const valueIds = (0, pricing_1.parseValueIds)(v.value_ids);
        return {
            id: v.id,
            value_ids: valueIds.map((vid) => valueMap.get(vid)).filter(Boolean),
            quantity: v.quantity,
            image: v.image,
            ...(0, pricing_1.calculateProductPricing)(v.price, taxRule, flashRule, discountRule),
            price_tiers: variantTiersMap.get(v.id) ?? [],
        };
    });
    // Build unique attributes & values strictly from variant values
    const attrMap = new Map();
    for (const row of valueRows) {
        if (!attrMap.has(row.attribute_id)) {
            attrMap.set(row.attribute_id, {
                id: row.attribute_id,
                name: (0, localization_1.getLocalizedText)(row.attribute_name, lang),
                values: new Map(),
            });
        }
        attrMap.get(row.attribute_id).values.set(row.id, {
            id: row.id,
            name: (0, localization_1.getLocalizedText)(row.name, lang),
            value: row.value ?? null,
        });
    }
    const galleryRaw = (0, localization_1.parseJsonIfNeeded)(p.gallery);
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
    const effectiveSizeChartId = await (0, sizeChartService_1.resolveProductSizeChartId)(db, {
        size_chart_id: p.size_chart_id,
        sub_category_id: p.sub_category_id,
        category_id: p.category_id,
    });
    return (0, response_1.SuccessResponse)(res, {
        product: {
            id: p.id,
            name: (0, localization_1.getLocalizedText)(p.name, lang),
            description: p.description ? (0, localization_1.getLocalizedText)(p.description, lang) : null,
            image: p.image,
            has_size_chart: Boolean(effectiveSizeChartId),
            size_chart_id: effectiveSizeChartId,
            custom_label: p.custom_label_name ? (0, localization_1.getLocalizedText)(p.custom_label_name, lang) : null,
            gallery: Array.isArray(galleryRaw) ? galleryRaw : [],
            ...(visibleStock !== undefined ? { stock: visibleStock } : {}),
            ...(reviewActive ? { rate: ratingMap?.get(p.id) ?? 0 } : {}),
            can_review: canReview,
            warrantly_note: p.warrantly_note,
            warranty: p.warranty_id
                ? {
                    id: p.warranty_id,
                    text: (0, localization_1.getLocalizedText)(p.warranty_text, lang),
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
    }, 200);
}
// 4.1 Public Products List (no auth, no api_key, no image/gallery/rate/can_review, excludes stock < 1)
async function getPublicProducts(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const rawRows = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
        price: schema_1.products.price,
        stock: schema_1.products.stock,
        stock_status: schema_1.products.stock_status,
        specific_stock: schema_1.products.specific_stock,
        tax_id: schema_1.products.tax_id,
        discount_id: schema_1.products.discount_id,
        flash_discount_id: schema_1.products.flash_discount_id,
        custom_label_name: schema_1.customLabels.name,
    })
        .from(schema_1.products)
        .leftJoin(schema_1.customLabels, (0, drizzle_orm_1.eq)(schema_1.products.custom_label_id, schema_1.customLabels.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"]), (0, drizzle_orm_1.gte)(schema_1.products.stock, 1)))
        .orderBy((0, drizzle_orm_1.desc)(schema_1.products.createdAt));
    const rows = rawRows.filter((p) => {
        if (p.stock_status === "specific" && p.specific_stock !== null && p.specific_stock < 1) {
            return false;
        }
        return p.stock >= 1;
    });
    if (rows.length === 0) {
        return (0, response_1.SuccessResponse)(res, { products: [] }, 200);
    }
    const productIds = rows.map((p) => p.id);
    const [{ taxMap, discountMap, flashDiscountMap }, joinedRows, variantRows] = await Promise.all([
        (0, pricing_1.loadPricingMapsForProducts)(db, rows),
        db
            .select({
            product_id: schema_1.productAttributes.product_id,
            attribute_id: schema_1.attributes.id,
            attribute_name: schema_1.attributes.name,
            value_id: schema_1.values.id,
            value_name: schema_1.values.name,
            value_code: schema_1.values.value,
        })
            .from(schema_1.productAttributes)
            .innerJoin(schema_1.attributes, (0, drizzle_orm_1.eq)(schema_1.productAttributes.attribute_id, schema_1.attributes.id))
            .leftJoin(schema_1.values, (0, drizzle_orm_1.eq)(schema_1.values.attribute_id, schema_1.attributes.id))
            .where((0, drizzle_orm_1.inArray)(schema_1.productAttributes.product_id, productIds)),
        db
            .select({
            product_id: schema_1.productValues.product_id,
            value_ids: schema_1.productValues.value_ids,
            quantity: schema_1.productValues.quantity,
        })
            .from(schema_1.productValues)
            .where((0, drizzle_orm_1.inArray)(schema_1.productValues.product_id, productIds)),
    ]);
    // Track which products have variants and which value_ids have quantity >= 1
    const productsWithVariants = new Set();
    const inStockValueIdsByProduct = new Map();
    for (const v of variantRows) {
        productsWithVariants.add(v.product_id);
        if (Number(v.quantity) >= 1) {
            if (!inStockValueIdsByProduct.has(v.product_id)) {
                inStockValueIdsByProduct.set(v.product_id, new Set());
            }
            const allowedSet = inStockValueIdsByProduct.get(v.product_id);
            for (const valId of (0, pricing_1.parseValueIds)(v.value_ids)) {
                allowedSet.add(valId);
            }
        }
    }
    const productAttrMap = new Map();
    for (const row of joinedRows) {
        if (!productAttrMap.has(row.product_id)) {
            productAttrMap.set(row.product_id, new Map());
        }
        const attrMap = productAttrMap.get(row.product_id);
        if (!attrMap.has(row.attribute_id)) {
            attrMap.set(row.attribute_id, {
                id: row.attribute_id,
                name: (0, localization_1.getLocalizedText)(row.attribute_name, lang),
                values: new Map(),
            });
        }
        if (row.value_id) {
            const hasVariants = productsWithVariants.has(row.product_id);
            const allowedSet = inStockValueIdsByProduct.get(row.product_id);
            if (!hasVariants || allowedSet?.has(row.value_id)) {
                attrMap.get(row.attribute_id).values.set(row.value_id, {
                    id: row.value_id,
                    name: (0, localization_1.getLocalizedText)(row.value_name, lang),
                    value: row.value_code ?? null,
                });
            }
        }
    }
    const formatted = rows.map((p) => {
        const pricing = (0, pricing_1.calculateProductPricing)(p.price, p.tax_id ? taxMap.get(p.tax_id) : null, p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null, p.discount_id ? discountMap.get(p.discount_id) : null);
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
            name: (0, localization_1.getLocalizedText)(p.name, lang),
            custom_label: p.custom_label_name ? (0, localization_1.getLocalizedText)(p.custom_label_name, lang) : null,
            ...(visibleStock !== undefined ? { stock: visibleStock } : {}),
            ...pricing,
            attributes: attrs,
        };
    });
    return (0, response_1.SuccessResponse)(res, { products: formatted }, 200);
}
// 5. Get Product Variant (productValues) by product_id & value_ids array with values & pricing
async function getUserProductVariant(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { product_id, value_ids } = req.body;
    const [p] = await db
        .select({
        id: schema_1.products.id,
        tax_id: schema_1.products.tax_id,
        discount_id: schema_1.products.discount_id,
        flash_discount_id: schema_1.products.flash_discount_id,
    })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, product_id), (0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"])))
        .limit(1);
    if (!p)
        throw new Errors_1.NotFound("Product not found");
    const variant = await (0, pricing_1.findMatchingVariant)(db, product_id, value_ids);
    if (!variant)
        throw new Errors_1.NotFound("Product variant not found");
    const [{ taxMap, discountMap, flashDiscountMap }, variantTiers] = await Promise.all([
        (0, pricing_1.loadPricingMapsForProducts)(db, [p]),
        (0, pricing_1.loadApplicablePriceTiers)(db, product_id, variant.id),
    ]);
    const taxRule = p.tax_id ? taxMap.get(p.tax_id) : null;
    const flashRule = p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null;
    const discountRule = p.discount_id ? discountMap.get(p.discount_id) : null;
    const pricing = (0, pricing_1.calculateProductPricing)(variant.price, taxRule, flashRule, discountRule);
    const priceTiersFormatted = variantTiers.map((t) => ({
        quantity: t.quantity,
        ...(0, pricing_1.calculateProductPricing)(t.price, taxRule, flashRule, discountRule),
    }));
    const variantValueIds = (0, pricing_1.parseValueIds)(variant.value_ids);
    const valueRows = variantValueIds.length > 0
        ? await db
            .select({ id: schema_1.values.id, name: schema_1.values.name, value: schema_1.values.value })
            .from(schema_1.values)
            .where((0, drizzle_orm_1.inArray)(schema_1.values.id, variantValueIds))
        : [];
    return (0, response_1.SuccessResponse)(res, {
        variant: {
            id: variant.id,
            quantity: variant.quantity,
            image: variant.image,
            ...pricing,
            price_tiers: priceTiersFormatted,
            values: valueRows.map((v) => ({
                id: v.id,
                name: (0, localization_1.getLocalizedText)(v.name, lang),
                value: v.value ?? null,
            })),
        },
    }, 200);
}
// 6. Products filtered by Brand ID (formatted like sub_admin/products, paginated)
async function getUserProductsByBrand(req, res) {
    const db = req.db;
    const { brand_id } = req.params;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const whereClause = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"]), (0, drizzle_orm_1.eq)(schema_1.products.brand_id, brand_id));
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.products)
        .where(whereClause);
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
        custom_label_name: schema_1.customLabels.name,
        warrantly_id: schema_1.products.warrantly_id,
        warranty_text: schema_1.warranties.text,
        warrantly_note: schema_1.products.warrantly_note,
        today_deal: schema_1.products.today_deal,
        free_shipping: schema_1.products.free_shipping,
        shipping_days: schema_1.products.shipping_days,
        stock: schema_1.products.stock,
        stock_status: schema_1.products.stock_status,
        specific_stock: schema_1.products.specific_stock,
        price: schema_1.products.price,
        image: schema_1.products.image,
        gallery: schema_1.products.gallery,
        published: schema_1.products.published,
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
        .where(whereClause)
        .limit(limit)
        .offset(offset);
    const productIds = allProducts.map((p) => p.id);
    const [allVariants, reviewActive] = await Promise.all([
        productIds.length > 0
            ? db.select().from(schema_1.productValues).where((0, drizzle_orm_1.inArray)(schema_1.productValues.product_id, productIds))
            : Promise.resolve([]),
        isReviewActive(db),
    ]);
    const ratingMap = reviewActive ? await loadProductRatingsMap(db, productIds) : null;
    const formatted = allProducts.map((p) => {
        const variants = allVariants
            .filter((v) => v.product_id === p.id)
            .map((v) => ({
            ...v,
            value_ids: (0, pricing_1.parseValueIds)(v.value_ids),
        }));
        const galleryRaw = (0, localization_1.parseJsonIfNeeded)(p.gallery);
        const visibleStock = resolveVisibleStock(p.stock, p.stock_status, p.specific_stock);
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
            custom_label: p.custom_label_name ? (0, localization_1.getLocalizedText)(p.custom_label_name, lang) : null,
            warranty: p.warrantly_id
                ? { id: p.warrantly_id, name: (0, localization_1.getLocalizedText)(p.warranty_text, lang) }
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
    return (0, response_1.SuccessResponse)(res, {
        products: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 7. Upsaling: Get recommended products (id, name) for a given product_id
async function getUserProductUpsaling(req, res) {
    const db = req.db;
    const { product_id } = req.params;
    const lang = (0, localization_1.extractLang)(req);
    const [product] = await db
        .select({
        id: schema_1.products.id,
        recomm_products_ids: schema_1.products.recomm_products_ids,
    })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, product_id), (0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"])))
        .limit(1);
    if (!product)
        throw new Errors_1.NotFound("Product not found");
    const parsed = (0, localization_1.parseJsonIfNeeded)(product.recomm_products_ids);
    const recommIds = Array.isArray(parsed)
        ? Array.from(new Set(parsed.map((id) => String(id).trim()).filter(Boolean)))
        : [];
    let recommProducts = [];
    if (recommIds.length > 0) {
        const rows = await db
            .select({ id: schema_1.products.id, name: schema_1.products.name })
            .from(schema_1.products)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(schema_1.products.id, recommIds), (0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"])));
        recommProducts = rows.map((rp) => ({
            id: rp.id,
            name: (0, localization_1.getLocalizedText)(rp.name, lang),
        }));
    }
    return (0, response_1.SuccessResponse)(res, { recomm_products_ids: recommProducts }, 200);
}
// 8. Best Seller: Top 10 published products ordered by seller_count DESC
async function getUserBestSellerProducts(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const rows = await db
        .select(productCardSelectFields)
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"])))
        .orderBy((0, drizzle_orm_1.desc)(schema_1.products.seller_count))
        .limit(10);
    const formatted = await formatProductCards(db, rows, lang);
    return (0, response_1.SuccessResponse)(res, { products: formatted }, 200);
}
// 9. Featured Products: Published products with is_featured = true, paginated
async function getUserFeaturedProducts(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const whereClause = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"]), (0, drizzle_orm_1.eq)(schema_1.products.is_featured, true));
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.products)
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select(productCardSelectFields)
        .from(schema_1.products)
        .where(whereClause)
        .limit(limit)
        .offset(offset);
    const formatted = await formatProductCards(db, rows, lang);
    return (0, response_1.SuccessResponse)(res, {
        products: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 10. Submit Product Review (Authenticated Customer)
var bundles_1 = require("./bundles");
Object.defineProperty(exports, "getUserBundles", { enumerable: true, get: function () { return bundles_1.getUserBundles; } });
Object.defineProperty(exports, "getUserBundleById", { enumerable: true, get: function () { return bundles_1.getUserBundleById; } });
async function reviewUserProduct(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const { product_id, rate } = req.body;
    const reviewActive = await isReviewActive(db);
    if (!reviewActive) {
        throw new Errors_1.BadRequest("Product reviews are currently disabled");
    }
    const [product] = await db
        .select({ id: schema_1.products.id })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, product_id), (0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["online", "all"])))
        .limit(1);
    if (!product) {
        throw new Errors_1.NotFound("Product not found");
    }
    const [alreadyReviewed, hasDelivered] = await Promise.all([
        hasCustomerReviewedProduct(db, customerId, product_id),
        hasDeliveredOrderWithProduct(db, customerId, product_id),
    ]);
    if (alreadyReviewed) {
        throw new Errors_1.BadRequest("You have already reviewed this product");
    }
    if (!hasDelivered) {
        throw new Errors_1.BadRequest("You can only review products from delivered orders");
    }
    const formattedRate = Number(rate).toFixed(2);
    await db.insert(schema_1.customerReviews).values({
        product_id,
        customer_id: customerId,
        rate: formattedRate,
    });
    const [createdReview] = await db
        .select()
        .from(schema_1.customerReviews)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.customerReviews.product_id, product_id), (0, drizzle_orm_1.eq)(schema_1.customerReviews.customer_id, customerId)))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Review submitted successfully",
        review: createdReview,
    }, 201);
}
