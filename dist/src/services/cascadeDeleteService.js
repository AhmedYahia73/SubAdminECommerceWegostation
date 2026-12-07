"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldDeleteChildren = shouldDeleteChildren;
exports.deleteProductsWithDependencies = deleteProductsWithDependencies;
exports.deleteCategoriesWithDependencies = deleteCategoriesWithDependencies;
exports.deleteAddressesWithDependencies = deleteAddressesWithDependencies;
exports.deleteZonesWithDependencies = deleteZonesWithDependencies;
exports.deleteCitiesWithDependencies = deleteCitiesWithDependencies;
exports.deleteRolesWithDependencies = deleteRolesWithDependencies;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
const imageService_1 = require("./imageService");
const localization_1 = require("../utils/localization");
/**
 * Reads `delete_children` (or `delete_childreen` alias) from body or query.
 * Defaults to `false` when omitted.
 */
function shouldDeleteChildren(req) {
    const raw = req.body?.delete_children ??
        req.body?.delete_childreen ??
        req.query?.delete_children ??
        req.query?.delete_childreen;
    if (typeof raw === "boolean")
        return raw;
    if (typeof raw === "string") {
        const normalized = raw.trim().toLowerCase();
        return normalized === "true" || normalized === "1";
    }
    return false;
}
async function deleteGalleryImages(gallery) {
    const parsed = (0, localization_1.parseJsonIfNeeded)(gallery);
    if (!Array.isArray(parsed))
        return;
    for (const url of parsed) {
        if (typeof url === "string" && url) {
            await (0, imageService_1.deleteImage)(url);
        }
    }
}
async function deleteProductsWithDependencies(db, productIds, _deleteChildren) {
    if (productIds.length === 0)
        return 0;
    const existing = await db.select().from(schema_1.products).where((0, drizzle_orm_1.inArray)(schema_1.products.id, productIds));
    if (existing.length === 0)
        return 0;
    const existingIds = existing.map((p) => p.id);
    const variants = await db
        .select()
        .from(schema_1.productValues)
        .where((0, drizzle_orm_1.inArray)(schema_1.productValues.product_id, existingIds));
    // Delete all product, gallery, and variant files from server before DB deletion
    for (const item of existing) {
        if (item.image)
            await (0, imageService_1.deleteImage)(item.image);
        await deleteGalleryImages(item.gallery);
    }
    for (const variant of variants) {
        if (variant.image)
            await (0, imageService_1.deleteImage)(variant.image);
    }
    await db.delete(schema_1.productValues).where((0, drizzle_orm_1.inArray)(schema_1.productValues.product_id, existingIds));
    await db.delete(schema_1.products).where((0, drizzle_orm_1.inArray)(schema_1.products.id, existingIds));
    return existing.length;
}
async function deleteCategoriesWithDependencies(db, categoryIds, deleteChildren) {
    if (categoryIds.length === 0)
        return 0;
    const existing = await db.select().from(schema_1.categories).where((0, drizzle_orm_1.inArray)(schema_1.categories.id, categoryIds));
    if (existing.length === 0)
        return 0;
    const rootIds = existing.map((c) => c.id);
    if (!deleteChildren) {
        const [childCat, childProd] = await Promise.all([
            db
                .select({ id: schema_1.categories.id })
                .from(schema_1.categories)
                .where((0, drizzle_orm_1.inArray)(schema_1.categories.category_id, rootIds))
                .limit(1),
            db
                .select({ id: schema_1.products.id })
                .from(schema_1.products)
                .where((0, drizzle_orm_1.inArray)(schema_1.products.category_id, rootIds))
                .limit(1),
        ]);
        if (childCat.length > 0 || childProd.length > 0) {
            throw new Errors_1.ConflictError("Cannot delete category(ies) because they have child categories or products. Pass delete_children=true to delete them.");
        }
        for (const item of existing) {
            if (item.banner)
                await (0, imageService_1.deleteImage)(item.banner);
            if (item.cover_image)
                await (0, imageService_1.deleteImage)(item.cover_image);
        }
        await db.delete(schema_1.categories).where((0, drizzle_orm_1.inArray)(schema_1.categories.id, rootIds));
        return existing.length;
    }
    // Recursively gather all descendant categories
    const collectedIds = new Set(rootIds);
    let frontier = [...rootIds];
    while (frontier.length > 0) {
        const children = await db
            .select({ id: schema_1.categories.id })
            .from(schema_1.categories)
            .where((0, drizzle_orm_1.inArray)(schema_1.categories.category_id, frontier));
        const nextFrontier = [];
        for (const child of children) {
            if (!collectedIds.has(child.id)) {
                collectedIds.add(child.id);
                nextFrontier.push(child.id);
            }
        }
        frontier = nextFrontier;
    }
    const allCategoryIds = Array.from(collectedIds);
    const allCategories = await db
        .select()
        .from(schema_1.categories)
        .where((0, drizzle_orm_1.inArray)(schema_1.categories.id, allCategoryIds));
    const childProducts = await db
        .select({ id: schema_1.products.id })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.inArray)(schema_1.products.category_id, allCategoryIds));
    if (childProducts.length > 0) {
        await deleteProductsWithDependencies(db, childProducts.map((p) => p.id), true);
    }
    for (const cat of allCategories) {
        if (cat.banner)
            await (0, imageService_1.deleteImage)(cat.banner);
        if (cat.cover_image)
            await (0, imageService_1.deleteImage)(cat.cover_image);
    }
    await db.delete(schema_1.categories).where((0, drizzle_orm_1.inArray)(schema_1.categories.id, allCategoryIds));
    return existing.length;
}
async function deleteAddressesWithDependencies(db, addressIds, deleteChildren) {
    if (addressIds.length === 0)
        return 0;
    const existing = await db.select().from(schema_1.addresses).where((0, drizzle_orm_1.inArray)(schema_1.addresses.id, addressIds));
    if (existing.length === 0)
        return 0;
    const existingIds = existing.map((a) => a.id);
    const relatedOrders = await db
        .select({ id: schema_1.orders.id, receipt: schema_1.orders.receipt })
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.inArray)(schema_1.orders.address_id, existingIds));
    if (relatedOrders.length > 0 && !deleteChildren) {
        throw new Errors_1.ConflictError("Cannot delete address(es) because they are referenced by orders. Pass delete_children=true to delete them.");
    }
    if (relatedOrders.length > 0) {
        for (const order of relatedOrders) {
            if (order.receipt)
                await (0, imageService_1.deleteImage)(order.receipt);
        }
        await db.delete(schema_1.orders).where((0, drizzle_orm_1.inArray)(schema_1.orders.address_id, existingIds));
    }
    await db.delete(schema_1.addresses).where((0, drizzle_orm_1.inArray)(schema_1.addresses.id, existingIds));
    return existing.length;
}
async function deleteZonesWithDependencies(db, zoneIds, deleteChildren) {
    if (zoneIds.length === 0)
        return 0;
    const existing = await db.select().from(schema_1.zones).where((0, drizzle_orm_1.inArray)(schema_1.zones.id, zoneIds));
    if (existing.length === 0)
        return 0;
    const existingIds = existing.map((z) => z.id);
    const relatedAddresses = await db
        .select({ id: schema_1.addresses.id })
        .from(schema_1.addresses)
        .where((0, drizzle_orm_1.inArray)(schema_1.addresses.zone_id, existingIds));
    if (relatedAddresses.length > 0 && !deleteChildren) {
        throw new Errors_1.ConflictError("Cannot delete zone(s) because they are referenced by addresses. Pass delete_children=true to delete them.");
    }
    if (relatedAddresses.length > 0) {
        await deleteAddressesWithDependencies(db, relatedAddresses.map((a) => a.id), true);
    }
    await db.delete(schema_1.zones).where((0, drizzle_orm_1.inArray)(schema_1.zones.id, existingIds));
    return existing.length;
}
async function deleteCitiesWithDependencies(db, cityIds, deleteChildren) {
    if (cityIds.length === 0)
        return 0;
    const existing = await db.select().from(schema_1.cities).where((0, drizzle_orm_1.inArray)(schema_1.cities.id, cityIds));
    if (existing.length === 0)
        return 0;
    const existingIds = existing.map((c) => c.id);
    const relatedZones = await db
        .select({ id: schema_1.zones.id })
        .from(schema_1.zones)
        .where((0, drizzle_orm_1.inArray)(schema_1.zones.city_id, existingIds));
    const zoneIds = relatedZones.map((z) => z.id);
    const addressCondition = zoneIds.length > 0
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.inArray)(schema_1.addresses.city_id, existingIds), (0, drizzle_orm_1.inArray)(schema_1.addresses.zone_id, zoneIds))
        : (0, drizzle_orm_1.inArray)(schema_1.addresses.city_id, existingIds);
    const relatedAddresses = await db
        .select({ id: schema_1.addresses.id })
        .from(schema_1.addresses)
        .where(addressCondition);
    if (relatedAddresses.length > 0 && !deleteChildren) {
        throw new Errors_1.ConflictError("Cannot delete city(ies) because they are referenced by addresses. Pass delete_children=true to delete them.");
    }
    if (relatedAddresses.length > 0) {
        await deleteAddressesWithDependencies(db, relatedAddresses.map((a) => a.id), true);
    }
    if (zoneIds.length > 0) {
        await db.delete(schema_1.zones).where((0, drizzle_orm_1.inArray)(schema_1.zones.id, zoneIds));
    }
    await db.delete(schema_1.cities).where((0, drizzle_orm_1.inArray)(schema_1.cities.id, existingIds));
    return existing.length;
}
async function deleteRolesWithDependencies(db, roleIds, deleteChildren) {
    if (roleIds.length === 0)
        return 0;
    const existing = await db.select().from(schema_1.roles).where((0, drizzle_orm_1.inArray)(schema_1.roles.id, roleIds));
    if (existing.length === 0)
        return 0;
    const existingIds = existing.map((r) => r.id);
    const [relatedAdmins, relatedStaff] = await Promise.all([
        db.select({ id: schema_1.admins.id }).from(schema_1.admins).where((0, drizzle_orm_1.inArray)(schema_1.admins.role_id, existingIds)).limit(1),
        db.select({ id: schema_1.staff.id }).from(schema_1.staff).where((0, drizzle_orm_1.inArray)(schema_1.staff.role_id, existingIds)).limit(1),
    ]);
    if ((relatedAdmins.length > 0 || relatedStaff.length > 0) && !deleteChildren) {
        throw new Errors_1.ConflictError("Cannot delete role(s) because they are assigned to admins or staff. Pass delete_children=true to delete them.");
    }
    if (relatedAdmins.length > 0) {
        await db.delete(schema_1.admins).where((0, drizzle_orm_1.inArray)(schema_1.admins.role_id, existingIds));
    }
    if (relatedStaff.length > 0) {
        await db.delete(schema_1.staff).where((0, drizzle_orm_1.inArray)(schema_1.staff.role_id, existingIds));
    }
    await db.delete(schema_1.permissions).where((0, drizzle_orm_1.inArray)(schema_1.permissions.role_id, existingIds));
    await db.delete(schema_1.roles).where((0, drizzle_orm_1.inArray)(schema_1.roles.id, existingIds));
    return existing.length;
}
