"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserBundles = getUserBundles;
exports.getUserBundleById = getUserBundleById;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pagination_1 = require("../../utils/pagination");
const search_1 = require("../../utils/search");
const pricing_1 = require("../../utils/pricing");
async function loadAndFormatBundles(db, bundleRows, lang, includeGallery) {
    if (bundleRows.length === 0)
        return [];
    const bundleIds = bundleRows.map((b) => b.id);
    const taxIds = Array.from(new Set(bundleRows.map((b) => b.tax_id).filter((id) => Boolean(id))));
    const [allItems, taxRows] = await Promise.all([
        db.select().from(schema_1.bundleItems).where((0, drizzle_orm_1.inArray)(schema_1.bundleItems.bundle_id, bundleIds)),
        taxIds.length > 0
            ? db
                .select({ id: schema_1.taxes.id, type: schema_1.taxes.type, amount: schema_1.taxes.amount, status: schema_1.taxes.status })
                .from(schema_1.taxes)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(schema_1.taxes.id, taxIds), (0, drizzle_orm_1.eq)(schema_1.taxes.status, true)))
            : Promise.resolve([]),
    ]);
    const taxMap = new Map(taxRows.map((t) => [t.id, { type: t.type, amount: t.amount, status: t.status }]));
    const productIds = Array.from(new Set(allItems.map((item) => item.product_id)));
    const allValueIds = Array.from(new Set(allItems.flatMap((item) => (0, pricing_1.parseValueIds)(item.values_ids))));
    const [productRows, variantRows, valueRows] = await Promise.all([
        productIds.length > 0
            ? db
                .select({
                id: schema_1.products.id,
                name: schema_1.products.name,
                stock: schema_1.products.stock,
                related_stock: schema_1.products.related_stock,
            })
                .from(schema_1.products)
                .where((0, drizzle_orm_1.inArray)(schema_1.products.id, productIds))
            : Promise.resolve([]),
        productIds.length > 0
            ? db
                .select({
                product_id: schema_1.productValues.product_id,
                value_ids: schema_1.productValues.value_ids,
                quantity: schema_1.productValues.quantity,
            })
                .from(schema_1.productValues)
                .where((0, drizzle_orm_1.inArray)(schema_1.productValues.product_id, productIds))
            : Promise.resolve([]),
        allValueIds.length > 0
            ? db
                .select({
                value_id: schema_1.values.id,
                value_name: schema_1.values.name,
                attribute_id: schema_1.attributes.id,
                attribute_name: schema_1.attributes.name,
            })
                .from(schema_1.values)
                .innerJoin(schema_1.attributes, (0, drizzle_orm_1.eq)(schema_1.values.attribute_id, schema_1.attributes.id))
                .where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValueIds))
            : Promise.resolve([]),
    ]);
    const productMap = new Map(productRows.map((p) => [
        p.id,
        {
            id: p.id,
            name: (0, localization_1.getLocalizedText)(p.name, lang),
            stock: p.stock,
            related_stock: p.related_stock,
        },
    ]));
    const variantsByProduct = new Map();
    for (const v of variantRows) {
        const list = variantsByProduct.get(v.product_id) ?? [];
        list.push({ value_ids: v.value_ids, quantity: v.quantity });
        variantsByProduct.set(v.product_id, list);
    }
    const valueInfoMap = new Map(valueRows.map((r) => [
        r.value_id,
        {
            id: r.value_id,
            name: (0, localization_1.getLocalizedText)(r.value_name, lang),
            attribute_id: r.attribute_id,
            attribute_name: (0, localization_1.getLocalizedText)(r.attribute_name, lang),
        },
    ]));
    const itemsByBundle = new Map();
    for (const item of allItems) {
        const list = itemsByBundle.get(item.bundle_id) ?? [];
        list.push(item);
        itemsByBundle.set(item.bundle_id, list);
    }
    const result = [];
    for (const b of bundleRows) {
        const items = itemsByBundle.get(b.id) ?? [];
        let allItemsInStock = true;
        const formattedItems = [];
        for (const item of items) {
            const productInfo = productMap.get(item.product_id);
            if (!productInfo) {
                allItemsInStock = false;
                break;
            }
            const itemValueIds = (0, pricing_1.parseValueIds)(item.values_ids);
            if (productInfo.related_stock) {
                if (productInfo.stock <= 0) {
                    allItemsInStock = false;
                    break;
                }
                if (itemValueIds.length > 0) {
                    const productVariants = variantsByProduct.get(item.product_id) ?? [];
                    const matchingVariant = productVariants.find((v) => (0, pricing_1.areValueIdSetsEqual)(v.value_ids, itemValueIds));
                    if (!matchingVariant || matchingVariant.quantity <= 0) {
                        allItemsInStock = false;
                        break;
                    }
                }
            }
            const attrMap = new Map();
            for (const vid of itemValueIds) {
                const info = valueInfoMap.get(vid);
                if (!info)
                    continue;
                if (!attrMap.has(info.attribute_id)) {
                    attrMap.set(info.attribute_id, {
                        id: info.attribute_id,
                        name: info.attribute_name,
                        values: [],
                    });
                }
                attrMap.get(info.attribute_id).values.push({
                    id: info.id,
                    name: info.name,
                });
            }
            formattedItems.push({
                product: { id: productInfo.id, name: productInfo.name },
                attributes: Array.from(attrMap.values()),
            });
        }
        if (!allItemsInStock)
            continue;
        const taxRule = b.tax_id ? taxMap.get(b.tax_id) ?? null : null;
        const pricing = (0, pricing_1.calculateProductPricing)(b.price, taxRule, null, null);
        const galleryRaw = includeGallery ? (0, localization_1.parseJsonIfNeeded)(b.gallery) : undefined;
        result.push({
            id: b.id,
            name: (0, localization_1.getLocalizedText)(b.name, lang),
            description: (0, localization_1.getLocalizedText)(b.description, lang),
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
async function getUserBundles(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const search = (0, search_1.extractSearchTerm)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const searchCondition = (0, search_1.buildJsonSearchCondition)([schema_1.bundles.name, schema_1.bundles.description], search);
    const whereClause = searchCondition
        ? (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.bundles.status, true), searchCondition)
        : (0, drizzle_orm_1.eq)(schema_1.bundles.status, true);
    const activeBundles = await db.select().from(schema_1.bundles).where(whereClause);
    const eligible = await loadAndFormatBundles(db, activeBundles, lang, false);
    const total = eligible.length;
    const paginated = eligible.slice(offset, offset + limit);
    return (0, response_1.SuccessResponse)(res, {
        bundles: paginated,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 2. Get Active In-Stock Bundle By ID (without auth)
async function getUserBundleById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = (0, localization_1.extractLang)(req);
    const [bundleRow] = await db
        .select()
        .from(schema_1.bundles)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.bundles.id, id), (0, drizzle_orm_1.eq)(schema_1.bundles.status, true)))
        .limit(1);
    if (!bundleRow)
        throw new Errors_1.NotFound("Bundle not found");
    const formatted = await loadAndFormatBundles(db, [bundleRow], lang, true);
    if (formatted.length === 0)
        throw new Errors_1.NotFound("Bundle not found");
    return (0, response_1.SuccessResponse)(res, { bundle: formatted[0] }, 200);
}
