"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assignTargetToProducts = assignTargetToProducts;
exports.assignTargetToCategories = assignTargetToCategories;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
const ASSIGNMENT_TARGETS = {
    discount: {
        table: schema_1.discounts,
        column: "discount_id",
        label: "Discount",
    },
    flash_discount: {
        table: schema_1.flashDiscounts,
        column: "flash_discount_id",
        label: "Flash discount",
    },
    tax: {
        table: schema_1.taxes,
        column: "tax_id",
        label: "Tax",
    },
};
async function ensureTargetExists(db, targetType, targetId) {
    const config = ASSIGNMENT_TARGETS[targetType];
    const existing = await db
        .select({ id: config.table.id })
        .from(config.table)
        .where((0, drizzle_orm_1.eq)(config.table.id, targetId))
        .limit(1);
    if (!existing[0]) {
        throw new Errors_1.NotFound(`${config.label} not found`);
    }
    return config;
}
/**
 * Expands the selected category IDs to include all descendant subcategories.
 */
function expandCategoryHierarchy(allCategories, selectedIds) {
    const childrenByParent = new Map();
    for (const cat of allCategories) {
        if (cat.parentId) {
            const list = childrenByParent.get(cat.parentId) || [];
            list.push(cat.id);
            childrenByParent.set(cat.parentId, list);
        }
    }
    const visited = new Set(selectedIds);
    const queue = [...selectedIds];
    while (queue.length > 0) {
        const current = queue.shift();
        const children = childrenByParent.get(current) || [];
        for (const childId of children) {
            if (!visited.has(childId)) {
                visited.add(childId);
                queue.push(childId);
            }
        }
    }
    return Array.from(visited);
}
/**
 * Assigns a discount, flash discount, or tax to multiple selected products.
 */
async function assignTargetToProducts(db, targetType, targetId, productIds) {
    const config = await ensureTargetExists(db, targetType, targetId);
    const uniqueProductIds = Array.from(new Set(productIds));
    const existingProducts = await db
        .select({ id: schema_1.products.id })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.inArray)(schema_1.products.id, uniqueProductIds));
    if (existingProducts.length === 0) {
        throw new Errors_1.NotFound("No matching products found");
    }
    const matchedIds = existingProducts.map((p) => p.id);
    await db
        .update(schema_1.products)
        .set({ [config.column]: targetId })
        .where((0, drizzle_orm_1.inArray)(schema_1.products.id, matchedIds));
    return {
        updatedCount: matchedIds.length,
        message: `${config.label} applied to ${matchedIds.length} product(s) successfully`,
    };
}
/**
 * Assigns a discount, flash discount, or tax to all products within the selected categories.
 */
async function assignTargetToCategories(db, targetType, targetId, categoryIds) {
    const config = await ensureTargetExists(db, targetType, targetId);
    const uniqueCategoryIds = Array.from(new Set(categoryIds));
    const allCategories = await db
        .select({ id: schema_1.categories.id, parentId: schema_1.categories.category_id })
        .from(schema_1.categories);
    const existingCategoryIdSet = new Set(allCategories.map((c) => c.id));
    const matchedRootIds = uniqueCategoryIds.filter((id) => existingCategoryIdSet.has(id));
    if (matchedRootIds.length === 0) {
        throw new Errors_1.NotFound("No matching categories found");
    }
    const expandedCategoryIds = expandCategoryHierarchy(allCategories, matchedRootIds);
    const matchingProducts = await db
        .select({ id: schema_1.products.id })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.or)((0, drizzle_orm_1.inArray)(schema_1.products.category_id, expandedCategoryIds), (0, drizzle_orm_1.inArray)(schema_1.products.sub_category_id, expandedCategoryIds)));
    if (matchingProducts.length === 0) {
        return {
            updatedCount: 0,
            message: "No products found in the selected categories",
        };
    }
    const matchedProductIds = matchingProducts.map((p) => p.id);
    await db
        .update(schema_1.products)
        .set({ [config.column]: targetId })
        .where((0, drizzle_orm_1.inArray)(schema_1.products.id, matchedProductIds));
    return {
        updatedCount: matchedProductIds.length,
        message: `${config.label} applied to ${matchedProductIds.length} product(s) in the selected categories successfully`,
    };
}
