"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllBundles = getAllBundles;
exports.getBundleLists = getBundleLists;
exports.getBundlesSelection = getBundlesSelection;
exports.getBundleById = getBundleById;
exports.createBundle = createBundle;
exports.updateBundle = updateBundle;
exports.deleteBundle = deleteBundle;
exports.bulkDeleteBundles = bulkDeleteBundles;
const schema_1 = require("../../models/schema");
const drizzle_orm_1 = require("drizzle-orm");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const imageService_1 = require("../../services/imageService");
const pagination_1 = require("../../utils/pagination");
const search_1 = require("../../utils/search");
const crypto_1 = require("crypto");
async function validateBundleRelations(db, taxId, items) {
    if (taxId) {
        const [taxExists] = await db
            .select({ id: schema_1.taxes.id })
            .from(schema_1.taxes)
            .where((0, drizzle_orm_1.eq)(schema_1.taxes.id, taxId))
            .limit(1);
        if (!taxExists)
            throw new Errors_1.NotFound("Tax not found");
    }
    if (!Array.isArray(items) || items.length === 0)
        return;
    const uniqueProductIds = Array.from(new Set(items.map((item) => item.product_id)));
    const existingProducts = await db
        .select({ id: schema_1.products.id })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.inArray)(schema_1.products.id, uniqueProductIds));
    if (existingProducts.length !== uniqueProductIds.length) {
        throw new Errors_1.NotFound("One or more products not found");
    }
    const uniqueValueIds = Array.from(new Set(items.flatMap((item) => (Array.isArray(item.values_ids) ? item.values_ids : []))));
    if (uniqueValueIds.length > 0) {
        const existingValues = await db
            .select({ id: schema_1.values.id })
            .from(schema_1.values)
            .where((0, drizzle_orm_1.inArray)(schema_1.values.id, uniqueValueIds));
        if (existingValues.length !== uniqueValueIds.length) {
            throw new Errors_1.NotFound("One or more values not found");
        }
    }
}
async function resolveGalleryUrls(req, gallery) {
    if (!Array.isArray(gallery) || gallery.length === 0)
        return [];
    return Promise.all(gallery.map(async (img) => {
        if (img.startsWith("http"))
            return img;
        return (0, imageService_1.uploadImage)(req, img, "uploads");
    }));
}
async function deleteBundleFiles(bundle) {
    if (bundle.image) {
        await (0, imageService_1.deleteImage)(bundle.image);
    }
    const parsedGallery = (0, localization_1.parseJsonIfNeeded)(bundle.gallery);
    const galleryUrls = Array.isArray(parsedGallery) ? parsedGallery : [];
    for (const url of galleryUrls) {
        await (0, imageService_1.deleteImage)(url);
    }
}
// 1. Get All Bundles (Paginated)
async function getAllBundles(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const search = (0, search_1.extractSearchTerm)(req);
    const whereCondition = (0, search_1.buildJsonSearchCondition)([schema_1.bundles.name, schema_1.bundles.description], search);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.bundles)
        .where(whereCondition);
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select({
        id: schema_1.bundles.id,
        name: schema_1.bundles.name,
        description: schema_1.bundles.description,
        image: schema_1.bundles.image,
        price: schema_1.bundles.price,
        status: schema_1.bundles.status,
        tax_id: schema_1.bundles.tax_id,
    })
        .from(schema_1.bundles)
        .where(whereCondition)
        .limit(limit)
        .offset(offset);
    const formatted = rows.map((b) => ({
        id: b.id,
        name: (0, localization_1.getLocalizedText)(b.name, lang),
        description: (0, localization_1.getLocalizedText)(b.description, lang),
        image: b.image,
        price: b.price,
        status: b.status,
        tax_id: b.tax_id,
    }));
    return (0, response_1.SuccessResponse)(res, {
        bundles: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 2. Relational Lists Endpoint for Creating / Editing Bundles
async function getBundleLists(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const [taxesRaw, productsRaw, valuesRaw] = await Promise.all([
        db.select({ id: schema_1.taxes.id, name: schema_1.taxes.name }).from(schema_1.taxes).where((0, drizzle_orm_1.eq)(schema_1.taxes.status, true)),
        db.select({ id: schema_1.products.id, name: schema_1.products.name }).from(schema_1.products).where((0, drizzle_orm_1.eq)(schema_1.products.published, true)),
        db.select({ id: schema_1.values.id, name: schema_1.values.name }).from(schema_1.values),
    ]);
    return (0, response_1.SuccessResponse)(res, {
        taxes: taxesRaw.map((t) => ({ id: t.id, name: (0, localization_1.getLocalizedText)(t.name, lang) })),
        products: productsRaw.map((p) => ({ id: p.id, name: (0, localization_1.getLocalizedText)(p.name, lang) })),
        values: valuesRaw.map((v) => ({ id: v.id, name: (0, localization_1.getLocalizedText)(v.name, lang) })),
    }, 200);
}
// 2.1 Selection List Endpoint for Bundles
async function getBundlesSelection(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const list = await db
        .select({ id: schema_1.bundles.id, name: schema_1.bundles.name })
        .from(schema_1.bundles)
        .where((0, drizzle_orm_1.eq)(schema_1.bundles.status, true));
    const formatted = list.map((b) => ({
        id: b.id,
        name: (0, localization_1.getLocalizedText)(b.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { bundles: formatted }, 200);
}
// 3. Get Bundle By ID
async function getBundleById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = (0, localization_1.extractLang)(req);
    const [b] = await db.select().from(schema_1.bundles).where((0, drizzle_orm_1.eq)(schema_1.bundles.id, id)).limit(1);
    if (!b)
        throw new Errors_1.NotFound("Bundle not found");
    const items = await db.select().from(schema_1.bundleItems).where((0, drizzle_orm_1.eq)(schema_1.bundleItems.bundle_id, id));
    const productIds = Array.from(new Set(items.map((item) => item.product_id)));
    const allValueIds = Array.from(new Set(items.flatMap((item) => {
        const parsed = (0, localization_1.parseJsonIfNeeded)(item.values_ids);
        return Array.isArray(parsed) ? parsed : [];
    })));
    const [productRows, valueRows] = await Promise.all([
        productIds.length > 0
            ? db.select({ id: schema_1.products.id, name: schema_1.products.name }).from(schema_1.products).where((0, drizzle_orm_1.inArray)(schema_1.products.id, productIds))
            : Promise.resolve([]),
        allValueIds.length > 0
            ? db.select({ id: schema_1.values.id, name: schema_1.values.name }).from(schema_1.values).where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValueIds))
            : Promise.resolve([]),
    ]);
    const productMap = new Map(productRows.map((p) => [p.id, { id: p.id, name: (0, localization_1.getLocalizedText)(p.name, lang) }]));
    const valueMap = new Map(valueRows.map((v) => [v.id, { id: v.id, name: (0, localization_1.getLocalizedText)(v.name, lang) }]));
    const formattedItems = items.map((item) => {
        const parsedValueIds = (0, localization_1.parseJsonIfNeeded)(item.values_ids);
        const valueIds = Array.isArray(parsedValueIds) ? parsedValueIds : [];
        return {
            id: item.id,
            product: productMap.get(item.product_id) ?? null,
            values: valueIds
                .map((vid) => valueMap.get(vid))
                .filter((v) => Boolean(v)),
        };
    });
    const bundle = {
        id: b.id,
        name: (0, localization_1.parseJsonIfNeeded)(b.name),
        description: (0, localization_1.parseJsonIfNeeded)(b.description),
        image: b.image,
        gallery: (0, localization_1.parseJsonIfNeeded)(b.gallery) || [],
        price: b.price,
        status: b.status,
        tax_id: b.tax_id,
        bundle_items: formattedItems,
    };
    return (0, response_1.SuccessResponse)(res, { bundle }, 200);
}
// 4. Create Bundle
async function createBundle(req, res) {
    const db = req.db;
    const { name, description, image, gallery, price, status, tax_id, bundle_items } = req.body;
    await validateBundleRelations(db, tax_id, bundle_items);
    const mainImageUrl = await (0, imageService_1.uploadImage)(req, image, "uploads");
    const galleryUrls = await resolveGalleryUrls(req, gallery);
    const bundleId = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.bundles).values({
        id: bundleId,
        name,
        description: description ?? null,
        image: mainImageUrl,
        gallery: galleryUrls,
        price: price !== undefined ? String(price) : "0.00",
        status: status ?? true,
        tax_id: tax_id ?? null,
    });
    if (Array.isArray(bundle_items) && bundle_items.length > 0) {
        await db.insert(schema_1.bundleItems).values(bundle_items.map((item) => ({
            bundle_id: bundleId,
            product_id: item.product_id,
            values_ids: Array.isArray(item.values_ids) ? item.values_ids : [],
        })));
    }
    return (0, response_1.SuccessResponse)(res, { message: "Bundle created successfully", id: bundleId }, 201);
}
// 5. Update Bundle
async function updateBundle(req, res) {
    const db = req.db;
    const { id } = req.params;
    const { name, description, image, gallery, price, status, tax_id, bundle_items } = req.body;
    const [existing] = await db.select().from(schema_1.bundles).where((0, drizzle_orm_1.eq)(schema_1.bundles.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Bundle not found");
    await validateBundleRelations(db, tax_id, bundle_items);
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (description !== undefined)
        updateData.description = description;
    if (price !== undefined)
        updateData.price = String(price);
    if (status !== undefined)
        updateData.status = Boolean(status);
    if (tax_id !== undefined)
        updateData.tax_id = tax_id;
    if (image !== undefined && image !== existing.image) {
        updateData.image = await (0, imageService_1.updateImage)(req, image, "uploads", existing.image);
    }
    if (gallery !== undefined) {
        const parsedOldGallery = (0, localization_1.parseJsonIfNeeded)(existing.gallery);
        const oldGallery = Array.isArray(parsedOldGallery) ? parsedOldGallery : [];
        const newGalleryList = Array.isArray(gallery) ? gallery : [];
        for (const oldUrl of oldGallery) {
            if (!newGalleryList.includes(oldUrl)) {
                await (0, imageService_1.deleteImage)(oldUrl);
            }
        }
        updateData.gallery = await resolveGalleryUrls(req, newGalleryList);
    }
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.bundles).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.bundles.id, id));
    }
    if (Array.isArray(bundle_items)) {
        await db.delete(schema_1.bundleItems).where((0, drizzle_orm_1.eq)(schema_1.bundleItems.bundle_id, id));
        if (bundle_items.length > 0) {
            await db.insert(schema_1.bundleItems).values(bundle_items.map((item) => ({
                bundle_id: id,
                product_id: item.product_id,
                values_ids: Array.isArray(item.values_ids) ? item.values_ids : [],
            })));
        }
    }
    return (0, response_1.SuccessResponse)(res, { message: "Bundle updated successfully" }, 200);
}
// 6. Delete Bundle (deletes image and gallery files from server first)
async function deleteBundle(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.bundles).where((0, drizzle_orm_1.eq)(schema_1.bundles.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Bundle not found");
    await deleteBundleFiles(existing);
    await db.delete(schema_1.bundleItems).where((0, drizzle_orm_1.eq)(schema_1.bundleItems.bundle_id, id));
    await db.delete(schema_1.bundles).where((0, drizzle_orm_1.eq)(schema_1.bundles.id, id));
    return (0, response_1.SuccessResponse)(res, { message: "Bundle deleted successfully" }, 200);
}
// 7. Bulk Delete Bundles
async function bulkDeleteBundles(req, res) {
    const db = req.db;
    const { ids } = req.body;
    const existing = await db.select().from(schema_1.bundles).where((0, drizzle_orm_1.inArray)(schema_1.bundles.id, ids));
    if (existing.length === 0) {
        return (0, response_1.SuccessResponse)(res, { message: "No matching bundles found", deletedCount: 0 }, 200);
    }
    for (const item of existing) {
        await deleteBundleFiles(item);
    }
    await db.delete(schema_1.bundleItems).where((0, drizzle_orm_1.inArray)(schema_1.bundleItems.bundle_id, ids));
    await db.delete(schema_1.bundles).where((0, drizzle_orm_1.inArray)(schema_1.bundles.id, ids));
    return (0, response_1.SuccessResponse)(res, {
        message: `${existing.length} bundle(s) deleted successfully`,
        deletedCount: existing.length,
    }, 200);
}
