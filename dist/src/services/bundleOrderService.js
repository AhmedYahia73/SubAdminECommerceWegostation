"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLocalizedValueNames = getLocalizedValueNames;
exports.buildInsufficientStockError = buildInsufficientStockError;
exports.validateAndPriceBundleOrder = validateAndPriceBundleOrder;
exports.applyStockDeductions = applyStockDeductions;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
const localization_1 = require("../utils/localization");
const pricing_1 = require("../utils/pricing");
async function getLocalizedValueNames(db, valueIds, lang) {
    if (valueIds.length === 0)
        return [];
    const rows = await db
        .select({ id: schema_1.values.id, name: schema_1.values.name })
        .from(schema_1.values)
        .where((0, drizzle_orm_1.inArray)(schema_1.values.id, valueIds));
    const map = new Map(rows.map((r) => [r.id, (0, localization_1.getLocalizedText)(r.name, lang)]));
    return valueIds.map((id) => map.get(id)).filter((n) => Boolean(n));
}
function buildInsufficientStockError(params) {
    const localizedProduct = (0, localization_1.getLocalizedText)(params.productName, params.lang) || "Product";
    const valuesLabel = params.valueNames && params.valueNames.length > 0
        ? ` (${params.valueNames.join(", ")})`
        : "";
    return new Errors_1.BadRequest(`Insufficient stock for "${localizedProduct}"${valuesLabel}. Available: ${params.availableStock}, Requested: ${params.requestedQuantity}`);
}
/**
 * Validates stock for all items in a bundle (when product.related_stock is true),
 * calculates bundle price/tax/final_price * quantity, and returns stock deductions.
 */
async function validateAndPriceBundleOrder(db, bundleId, quantity, lang) {
    const [bundle] = await db
        .select()
        .from(schema_1.bundles)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.bundles.id, bundleId), (0, drizzle_orm_1.eq)(schema_1.bundles.status, true)))
        .limit(1);
    if (!bundle)
        throw new Errors_1.NotFound("Bundle not found");
    const items = await db
        .select()
        .from(schema_1.bundleItems)
        .where((0, drizzle_orm_1.eq)(schema_1.bundleItems.bundle_id, bundleId));
    const productIds = Array.from(new Set(items.map((item) => item.product_id)));
    const allValueIds = Array.from(new Set(items.flatMap((item) => (0, pricing_1.parseValueIds)(item.values_ids))));
    const [productRows, variantRows, valueRows, taxRows] = await Promise.all([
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
                id: schema_1.productValues.id,
                product_id: schema_1.productValues.product_id,
                value_ids: schema_1.productValues.value_ids,
                quantity: schema_1.productValues.quantity,
            })
                .from(schema_1.productValues)
                .where((0, drizzle_orm_1.inArray)(schema_1.productValues.product_id, productIds))
            : Promise.resolve([]),
        allValueIds.length > 0
            ? db
                .select({ id: schema_1.values.id, name: schema_1.values.name })
                .from(schema_1.values)
                .where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValueIds))
            : Promise.resolve([]),
        bundle.tax_id
            ? db
                .select({ id: schema_1.taxes.id, type: schema_1.taxes.type, amount: schema_1.taxes.amount, status: schema_1.taxes.status })
                .from(schema_1.taxes)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.taxes.id, bundle.tax_id), (0, drizzle_orm_1.eq)(schema_1.taxes.status, true)))
                .limit(1)
            : Promise.resolve([]),
    ]);
    const productMap = new Map(productRows.map((p) => [p.id, p]));
    const valueMap = new Map(valueRows.map((v) => [v.id, (0, localization_1.getLocalizedText)(v.name, lang)]));
    const variantsByProduct = new Map();
    for (const v of variantRows) {
        const list = variantsByProduct.get(v.product_id) ?? [];
        list.push({ id: v.id, value_ids: v.value_ids, quantity: v.quantity });
        variantsByProduct.set(v.product_id, list);
    }
    const deductions = [];
    for (const item of items) {
        const product = productMap.get(item.product_id);
        if (!product) {
            throw new Errors_1.NotFound("One or more bundle products not found");
        }
        const itemValueIds = (0, pricing_1.parseValueIds)(item.values_ids);
        const valueNames = itemValueIds
            .map((vid) => valueMap.get(vid))
            .filter((n) => Boolean(n));
        let matchedVariantId = null;
        let matchedVariantQty = null;
        if (itemValueIds.length > 0) {
            const variants = variantsByProduct.get(item.product_id) ?? [];
            const variant = variants.find((v) => (0, pricing_1.areValueIdSetsEqual)(v.value_ids, itemValueIds));
            if (!variant) {
                throw new Errors_1.NotFound("Product variant in bundle not found");
            }
            matchedVariantId = variant.id;
            matchedVariantQty = variant.quantity;
        }
        if (product.related_stock) {
            if (matchedVariantQty !== null) {
                if (quantity > matchedVariantQty) {
                    throw buildInsufficientStockError({
                        productName: product.name,
                        valueNames,
                        availableStock: matchedVariantQty,
                        requestedQuantity: quantity,
                        lang,
                    });
                }
            }
            if (quantity > product.stock) {
                throw buildInsufficientStockError({
                    productName: product.name,
                    valueNames,
                    availableStock: product.stock,
                    requestedQuantity: quantity,
                    lang,
                });
            }
            deductions.push({
                productId: product.id,
                variantId: matchedVariantId,
                quantity,
            });
        }
    }
    const taxRule = taxRows[0]
        ? { type: taxRows[0].type, amount: taxRows[0].amount, status: taxRows[0].status }
        : null;
    const unitPricing = (0, pricing_1.calculateProductPricing)(bundle.price, taxRule, null, null);
    const price = (0, pricing_1.round2)(unitPricing.price * quantity);
    const tax = (0, pricing_1.round2)(unitPricing.tax * quantity);
    const final_price = Math.max(0, (0, pricing_1.round2)(price + tax));
    return {
        price: price.toFixed(2),
        tax: tax.toFixed(2),
        discount: "0.00",
        final_price: final_price.toFixed(2),
        deductions,
    };
}
/**
 * Applies stock deductions to products.stock and product_values.quantity.
 */
async function applyStockDeductions(db, deductions) {
    for (const d of deductions) {
        await db
            .update(schema_1.products)
            .set({ stock: (0, drizzle_orm_1.sql) `GREATEST(0, ${schema_1.products.stock} - ${d.quantity})` })
            .where((0, drizzle_orm_1.eq)(schema_1.products.id, d.productId));
        if (d.variantId) {
            await db
                .update(schema_1.productValues)
                .set({ quantity: (0, drizzle_orm_1.sql) `GREATEST(0, ${schema_1.productValues.quantity} - ${d.quantity})` })
                .where((0, drizzle_orm_1.eq)(schema_1.productValues.id, d.variantId));
        }
    }
}
