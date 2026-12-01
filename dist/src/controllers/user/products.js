"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserProducts = getUserProducts;
exports.getUserDiscountedProducts = getUserDiscountedProducts;
exports.getUserFlashDiscountProducts = getUserFlashDiscountProducts;
exports.getUserProductById = getUserProductById;
exports.getUserProductVariant = getUserProductVariant;
exports.getUserProductsByBrand = getUserProductsByBrand;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pagination_1 = require("../../utils/pagination");
const pricing_1 = require("../../utils/pricing");
async function formatProductCards(db, rows, lang, now = new Date()) {
    const { taxMap, discountMap, flashDiscountMap } = await (0, pricing_1.loadPricingMapsForProducts)(db, rows);
    return rows.map((p) => {
        const pricing = (0, pricing_1.calculateProductPricing)(p.price, p.tax_id ? taxMap.get(p.tax_id) : null, p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null, p.discount_id ? discountMap.get(p.discount_id) : null, now);
        return {
            id: p.id,
            name: (0, localization_1.getLocalizedText)(p.name, lang),
            image: p.image,
            ...pricing,
        };
    });
}
// 1. Products (optionally filtered by category_id, paginated)
async function getUserProducts(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const categoryId = req.query.category_id;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const conditions = [(0, drizzle_orm_1.eq)(schema_1.products.published, true)];
    if (categoryId) {
        conditions.push((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.products.category_id, categoryId), (0, drizzle_orm_1.eq)(schema_1.products.sub_category_id, categoryId)));
    }
    const whereClause = (0, drizzle_orm_1.and)(...conditions);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.products)
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
        image: schema_1.products.image,
        price: schema_1.products.price,
        tax_id: schema_1.products.tax_id,
        discount_id: schema_1.products.discount_id,
        flash_discount_id: schema_1.products.flash_discount_id,
    })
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
// 2. Products with active discount (discount_id IS NOT NULL and discount.status = true, paginated)
async function getUserDiscountedProducts(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const whereClause = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.isNotNull)(schema_1.products.discount_id), (0, drizzle_orm_1.eq)(schema_1.discounts.status, true));
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.products)
        .innerJoin(schema_1.discounts, (0, drizzle_orm_1.eq)(schema_1.products.discount_id, schema_1.discounts.id))
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
        image: schema_1.products.image,
        price: schema_1.products.price,
        tax_id: schema_1.products.tax_id,
        discount_id: schema_1.products.discount_id,
        flash_discount_id: schema_1.products.flash_discount_id,
    })
        .from(schema_1.products)
        .innerJoin(schema_1.discounts, (0, drizzle_orm_1.eq)(schema_1.products.discount_id, schema_1.discounts.id))
        .where(whereClause)
        .limit(limit)
        .offset(offset);
    const formatted = await formatProductCards(db, rows, lang);
    return (0, response_1.SuccessResponse)(res, {
        products: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 3. Products with active flash discount (flash_discount_id IS NOT NULL, status = true, now between start_date & end_date, paginated)
async function getUserFlashDiscountProducts(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const now = new Date();
    const whereClause = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.isNotNull)(schema_1.products.flash_discount_id), (0, drizzle_orm_1.eq)(schema_1.flashDiscounts.status, true), (0, drizzle_orm_1.lte)(schema_1.flashDiscounts.start_date, now), (0, drizzle_orm_1.gte)(schema_1.flashDiscounts.end_date, now));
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
        tax_id: schema_1.products.tax_id,
        discount_id: schema_1.products.discount_id,
        flash_discount_id: schema_1.products.flash_discount_id,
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
// 4. Product Details by ID with joined productAttributes -> attributes (id, name) -> values (id, name) & pricing
async function getUserProductById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = (0, localization_1.extractLang)(req);
    const [p] = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
        image: schema_1.products.image,
        price: schema_1.products.price,
        gallery: schema_1.products.gallery,
        tax_id: schema_1.products.tax_id,
        discount_id: schema_1.products.discount_id,
        flash_discount_id: schema_1.products.flash_discount_id,
    })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, id), (0, drizzle_orm_1.eq)(schema_1.products.published, true)))
        .limit(1);
    if (!p)
        throw new Errors_1.NotFound("Product not found");
    const { taxMap, discountMap, flashDiscountMap } = await (0, pricing_1.loadPricingMapsForProducts)(db, [p]);
    const pricing = (0, pricing_1.calculateProductPricing)(p.price, p.tax_id ? taxMap.get(p.tax_id) : null, p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null, p.discount_id ? discountMap.get(p.discount_id) : null);
    // Join productAttributes -> attributes -> values
    const joinedRows = await db
        .select({
        attribute_id: schema_1.attributes.id,
        attribute_name: schema_1.attributes.name,
        value_id: schema_1.values.id,
        value_name: schema_1.values.name,
    })
        .from(schema_1.productAttributes)
        .innerJoin(schema_1.attributes, (0, drizzle_orm_1.eq)(schema_1.productAttributes.attribute_id, schema_1.attributes.id))
        .leftJoin(schema_1.values, (0, drizzle_orm_1.eq)(schema_1.values.attribute_id, schema_1.attributes.id))
        .where((0, drizzle_orm_1.eq)(schema_1.productAttributes.product_id, id));
    const attrMap = new Map();
    for (const row of joinedRows) {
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
    const galleryRaw = (0, localization_1.parseJsonIfNeeded)(p.gallery);
    return (0, response_1.SuccessResponse)(res, {
        product: {
            id: p.id,
            name: (0, localization_1.getLocalizedText)(p.name, lang),
            image: p.image,
            gallery: Array.isArray(galleryRaw) ? galleryRaw : [],
            ...pricing,
            attributes: Array.from(attrMap.values()),
        },
    }, 200);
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
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, product_id), (0, drizzle_orm_1.eq)(schema_1.products.published, true)))
        .limit(1);
    if (!p)
        throw new Errors_1.NotFound("Product not found");
    const variant = await (0, pricing_1.findMatchingVariant)(db, product_id, value_ids);
    if (!variant)
        throw new Errors_1.NotFound("Product variant not found");
    const { taxMap, discountMap, flashDiscountMap } = await (0, pricing_1.loadPricingMapsForProducts)(db, [p]);
    const pricing = (0, pricing_1.calculateProductPricing)(variant.price, p.tax_id ? taxMap.get(p.tax_id) : null, p.flash_discount_id ? flashDiscountMap.get(p.flash_discount_id) : null, p.discount_id ? discountMap.get(p.discount_id) : null);
    const variantValueIds = (0, pricing_1.parseValueIds)(variant.value_ids);
    const valueRows = variantValueIds.length > 0
        ? await db
            .select({ id: schema_1.values.id, name: schema_1.values.name })
            .from(schema_1.values)
            .where((0, drizzle_orm_1.inArray)(schema_1.values.id, variantValueIds))
        : [];
    return (0, response_1.SuccessResponse)(res, {
        variant: {
            id: variant.id,
            quantity: variant.quantity,
            image: variant.image,
            ...pricing,
            values: valueRows.map((v) => ({
                id: v.id,
                name: (0, localization_1.getLocalizedText)(v.name, lang),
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
    const whereClause = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.eq)(schema_1.products.brand_id, brand_id));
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
        warrantly_id: schema_1.products.warrantly_id,
        warranty_text: schema_1.warranties.text,
        warrantly_note: schema_1.products.warrantly_note,
        today_deal: schema_1.products.today_deal,
        free_shipping: schema_1.products.free_shipping,
        shipping_days: schema_1.products.shipping_days,
        stock: schema_1.products.stock,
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
        .leftJoin(schema_1.warranties, (0, drizzle_orm_1.eq)(schema_1.products.warrantly_id, schema_1.warranties.id))
        .where(whereClause)
        .limit(limit)
        .offset(offset);
    const productIds = allProducts.map((p) => p.id);
    const allVariants = productIds.length > 0
        ? await db.select().from(schema_1.productValues).where((0, drizzle_orm_1.inArray)(schema_1.productValues.product_id, productIds))
        : [];
    const formatted = allProducts.map((p) => {
        const variants = allVariants
            .filter((v) => v.product_id === p.id)
            .map((v) => ({
            ...v,
            value_ids: (0, pricing_1.parseValueIds)(v.value_ids),
        }));
        const galleryRaw = (0, localization_1.parseJsonIfNeeded)(p.gallery);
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
