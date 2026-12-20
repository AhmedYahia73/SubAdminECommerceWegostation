"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveVariantsByProductIds = resolveVariantsByProductIds;
exports.validateProductVariant = validateProductVariant;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const helpers_1 = require("./helpers");
function parseValueIds(raw) {
    if (Array.isArray(raw))
        return raw.map(String).filter(Boolean);
    if (typeof raw === "string") {
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
        }
        catch {
            return [];
        }
    }
    return [];
}
/**
 * Resolves `product_values` rows for the given product IDs into unified attribute-value choices.
 */
async function resolveVariantsByProductIds(db, productIds) {
    const byProductId = new Map();
    const byVariantId = new Map();
    if (productIds.length === 0)
        return { byProductId, byVariantId };
    const pvRows = await db
        .select()
        .from(schema_1.productValues)
        .where((0, drizzle_orm_1.inArray)(schema_1.productValues.product_id, productIds));
    if (pvRows.length === 0)
        return { byProductId, byVariantId };
    const allValueIds = Array.from(new Set(pvRows.flatMap((pv) => parseValueIds(pv.value_ids))));
    const valMap = new Map();
    const attrMap = new Map();
    if (allValueIds.length > 0) {
        const valRows = await db.select().from(schema_1.values).where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValueIds));
        for (const v of valRows)
            valMap.set(v.id, v);
        const attrIds = Array.from(new Set(valRows.map((v) => v.attribute_id)));
        if (attrIds.length > 0) {
            const attrRows = await db.select().from(schema_1.attributes).where((0, drizzle_orm_1.inArray)(schema_1.attributes.id, attrIds));
            for (const a of attrRows)
                attrMap.set(a.id, a);
        }
    }
    for (const pv of pvRows) {
        const valueIds = parseValueIds(pv.value_ids);
        const resolvedAttrs = [];
        for (const vid of valueIds) {
            const valRow = valMap.get(vid);
            if (!valRow)
                continue;
            const attrRow = attrMap.get(valRow.attribute_id);
            if (!attrRow)
                continue;
            const attrName = (0, helpers_1.extractLocalizedName)(attrRow.name);
            const valName = (0, helpers_1.extractLocalizedName)(valRow.name);
            resolvedAttrs.push({
                id: attrRow.id,
                name: attrName.name,
                nameAr: attrName.nameAr,
                value: {
                    id: valRow.id,
                    name: valName.name,
                    nameAr: valName.nameAr,
                },
            });
        }
        const variant = {
            productValueId: pv.id,
            productId: pv.product_id,
            sku: pv.sku ?? null,
            scanCode: pv.scan_code ?? null,
            price: (0, helpers_1.toNum)(pv.price, 0),
            image: pv.image ?? null,
            attributes: resolvedAttrs,
        };
        byVariantId.set(pv.id, variant);
        const list = byProductId.get(pv.product_id) ?? [];
        list.push(variant);
        byProductId.set(pv.product_id, list);
    }
    return { byProductId, byVariantId };
}
/**
 * Validates that `productValueId` matches whether the product has variations in `product_values`.
 */
async function validateProductVariant(db, productId, productValueId) {
    const pvRows = await db
        .select({ id: schema_1.productValues.id })
        .from(schema_1.productValues)
        .where((0, drizzle_orm_1.eq)(schema_1.productValues.product_id, productId));
    const normalizedId = productValueId && productValueId.trim() ? productValueId.trim() : null;
    if (pvRows.length > 0) {
        if (!normalizedId) {
            throw new Errors_1.BadRequest("productValueId is required for products with variations");
        }
        if (!pvRows.some((r) => r.id === normalizedId)) {
            throw new Errors_1.BadRequest("productValueId does not belong to this product");
        }
        return normalizedId;
    }
    if (normalizedId) {
        throw new Errors_1.BadRequest("productValueId must be null for products without variations");
    }
    return null;
}
