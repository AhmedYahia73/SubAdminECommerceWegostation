"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CART_STALE_MS = void 0;
exports.isCartStale24h = isCartStale24h;
exports.computeOrderProductTotals = computeOrderProductTotals;
exports.recalculateOrderCart = recalculateOrderCart;
exports.syncCartWithLiveCatalog = syncCartWithLiveCatalog;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
const pricing_1 = require("../utils/pricing");
const bundleOrderService_1 = require("./bundleOrderService");
exports.CART_STALE_MS = 24 * 60 * 60 * 1000;
function isCartStale24h(updatedAt) {
    const updatedMs = new Date(updatedAt).getTime();
    if (Number.isNaN(updatedMs))
        return false;
    return Date.now() - updatedMs >= exports.CART_STALE_MS;
}
async function computeOrderProductTotals(db, productId, valueIds, quantity, lang) {
    const [product] = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
        stock: schema_1.products.stock,
        related_stock: schema_1.products.related_stock,
        price: schema_1.products.price,
        tax_id: schema_1.products.tax_id,
        discount_id: schema_1.products.discount_id,
        flash_discount_id: schema_1.products.flash_discount_id,
    })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, productId), (0, drizzle_orm_1.eq)(schema_1.products.published, true)))
        .limit(1);
    if (!product)
        throw new Errors_1.NotFound("Product not found");
    const normalizedValueIds = (0, pricing_1.normalizeValueIds)(valueIds);
    let unitBasePrice = product.price;
    let variantId = null;
    let variantQuantity = null;
    if (normalizedValueIds.length > 0) {
        const variant = await (0, pricing_1.findMatchingVariant)(db, productId, normalizedValueIds);
        if (!variant)
            throw new Errors_1.NotFound("Product variant not found");
        unitBasePrice = variant.price;
        variantId = variant.id;
        variantQuantity = variant.quantity;
    }
    const valueNames = await (0, bundleOrderService_1.getLocalizedValueNames)(db, normalizedValueIds, lang);
    (0, pricing_1.assertProductStock)({
        productName: product.name,
        productStock: product.stock,
        relatedStock: product.related_stock,
        requestedQuantity: quantity,
        variantQuantity,
        valueNames,
        lang,
    });
    const [{ taxMap, discountMap, flashDiscountMap }, tiers] = await Promise.all([
        (0, pricing_1.loadPricingMapsForProducts)(db, [product]),
        (0, pricing_1.loadApplicablePriceTiers)(db, productId, variantId),
    ]);
    const taxRule = product.tax_id ? taxMap.get(product.tax_id) : null;
    const flashRule = product.flash_discount_id ? flashDiscountMap.get(product.flash_discount_id) : null;
    const discountRule = product.discount_id ? discountMap.get(product.discount_id) : null;
    let price;
    let tax;
    let discount;
    let final_price;
    if (tiers.length > 0) {
        const totalBasePrice = (0, pricing_1.resolveTieredTotalBasePrice)(unitBasePrice, quantity, tiers);
        const totalPricing = (0, pricing_1.calculateProductPricing)(totalBasePrice, taxRule, flashRule, discountRule);
        price = totalPricing.price;
        tax = totalPricing.tax;
        discount = totalPricing.discount;
        final_price = totalPricing.final_price;
    }
    else {
        const unitPricing = (0, pricing_1.calculateProductPricing)(unitBasePrice, taxRule, flashRule, discountRule);
        price = (0, pricing_1.round2)(unitPricing.price * quantity);
        tax = (0, pricing_1.round2)(unitPricing.tax * quantity);
        discount = (0, pricing_1.round2)(unitPricing.discount * quantity);
        final_price = Math.max(0, (0, pricing_1.round2)(price + tax - discount));
    }
    return {
        normalizedValueIds,
        price: price.toFixed(2),
        tax: tax.toFixed(2),
        discount: discount.toFixed(2),
        final_price: final_price.toFixed(2),
    };
}
async function recalculateOrderCart(db, cartId) {
    const items = await db
        .select()
        .from(schema_1.orderProduct)
        .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cartId));
    let totalPrice = 0;
    let totalDiscount = 0;
    let totalTax = 0;
    let totalFinalPrice = 0;
    for (const item of items) {
        totalPrice += Number(item.price) || 0;
        totalDiscount += Number(item.discount) || 0;
        totalTax += Number(item.tax) || 0;
        totalFinalPrice += Number(item.final_price) || 0;
    }
    await db
        .update(schema_1.orderCart)
        .set({
        price: (0, pricing_1.round2)(totalPrice).toFixed(2),
        discount: (0, pricing_1.round2)(totalDiscount).toFixed(2),
        tax: (0, pricing_1.round2)(totalTax).toFixed(2),
        final_price: (0, pricing_1.round2)(totalFinalPrice).toFixed(2),
    })
        .where((0, drizzle_orm_1.eq)(schema_1.orderCart.id, cartId));
}
async function computeLiveBundleTotals(db, bundleId, quantity) {
    const [bundle] = await db
        .select()
        .from(schema_1.bundles)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.bundles.id, bundleId), (0, drizzle_orm_1.eq)(schema_1.bundles.status, true)))
        .limit(1);
    if (!bundle)
        return { remove: true };
    const items = await db
        .select()
        .from(schema_1.bundleItems)
        .where((0, drizzle_orm_1.eq)(schema_1.bundleItems.bundle_id, bundleId));
    const productIds = Array.from(new Set(items.map((i) => i.product_id)));
    const [productRows, variantRows, taxRows] = await Promise.all([
        productIds.length > 0
            ? db
                .select({
                id: schema_1.products.id,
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
        bundle.tax_id
            ? db
                .select({ id: schema_1.taxes.id, type: schema_1.taxes.type, amount: schema_1.taxes.amount, status: schema_1.taxes.status })
                .from(schema_1.taxes)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.taxes.id, bundle.tax_id), (0, drizzle_orm_1.eq)(schema_1.taxes.status, true)))
                .limit(1)
            : Promise.resolve([]),
    ]);
    const productMap = new Map(productRows.map((p) => [p.id, p]));
    const variantsByProduct = new Map();
    for (const v of variantRows) {
        const list = variantsByProduct.get(v.product_id) ?? [];
        list.push({ value_ids: v.value_ids, quantity: v.quantity });
        variantsByProduct.set(v.product_id, list);
    }
    for (const item of items) {
        const product = productMap.get(item.product_id);
        if (!product)
            return { remove: true };
        const itemValueIds = (0, pricing_1.parseValueIds)(item.values_ids);
        let variantQty = null;
        if (itemValueIds.length > 0) {
            const variants = variantsByProduct.get(item.product_id) ?? [];
            const variant = variants.find((v) => (0, pricing_1.areValueIdSetsEqual)(v.value_ids, itemValueIds));
            if (!variant)
                return { remove: true };
            variantQty = variant.quantity;
        }
        if (product.related_stock) {
            if (product.stock <= 0 || (variantQty !== null && variantQty <= 0)) {
                return { remove: true };
            }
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
        remove: false,
        price: price.toFixed(2),
        tax: tax.toFixed(2),
        discount: "0.00",
        final_price: final_price.toFixed(2),
    };
}
/**
 * Re-validates all items in an order_cart against live catalog prices, taxes,
 * discounts, flash discounts, and stock.
 * Removes unavailable or out-of-stock (when related_stock is true) items,
 * updates changed prices, and recalculates order_cart totals.
 */
async function syncCartWithLiveCatalog(db, cartId) {
    const items = await db
        .select()
        .from(schema_1.orderProduct)
        .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cartId));
    if (items.length === 0)
        return { changed: false, removedCount: 0 };
    const idsToRemove = [];
    let hasChanges = false;
    for (const item of items) {
        if (item.bundle_id) {
            const live = await computeLiveBundleTotals(db, item.bundle_id, item.quantity);
            if (live.remove) {
                idsToRemove.push(item.id);
                hasChanges = true;
                continue;
            }
            if (Number(item.price).toFixed(2) !== live.price ||
                Number(item.tax).toFixed(2) !== live.tax ||
                Number(item.discount).toFixed(2) !== live.discount ||
                Number(item.final_price).toFixed(2) !== live.final_price) {
                await db
                    .update(schema_1.orderProduct)
                    .set({
                    price: live.price,
                    tax: live.tax,
                    discount: live.discount,
                    final_price: live.final_price,
                })
                    .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, item.id));
                hasChanges = true;
            }
            continue;
        }
        if (!item.product_id) {
            idsToRemove.push(item.id);
            hasChanges = true;
            continue;
        }
        const [product] = await db
            .select({
            id: schema_1.products.id,
            stock: schema_1.products.stock,
            related_stock: schema_1.products.related_stock,
            price: schema_1.products.price,
            tax_id: schema_1.products.tax_id,
            discount_id: schema_1.products.discount_id,
            flash_discount_id: schema_1.products.flash_discount_id,
        })
            .from(schema_1.products)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, item.product_id), (0, drizzle_orm_1.eq)(schema_1.products.published, true)))
            .limit(1);
        if (!product) {
            idsToRemove.push(item.id);
            hasChanges = true;
            continue;
        }
        const valIds = (0, pricing_1.parseValueIds)(item.value_ids);
        let unitBasePrice = product.price;
        let variantId = null;
        let variantQty = null;
        if (valIds.length > 0) {
            const variant = await (0, pricing_1.findMatchingVariant)(db, item.product_id, valIds);
            if (!variant) {
                idsToRemove.push(item.id);
                hasChanges = true;
                continue;
            }
            unitBasePrice = variant.price;
            variantId = variant.id;
            variantQty = variant.quantity;
        }
        if (product.related_stock) {
            const available = variantQty !== null ? variantQty : product.stock;
            if (available <= 0) {
                idsToRemove.push(item.id);
                hasChanges = true;
                continue;
            }
        }
        const [{ taxMap, discountMap, flashDiscountMap }, tiers] = await Promise.all([
            (0, pricing_1.loadPricingMapsForProducts)(db, [product]),
            (0, pricing_1.loadApplicablePriceTiers)(db, item.product_id, variantId),
        ]);
        const taxRule = product.tax_id ? taxMap.get(product.tax_id) : null;
        const flashRule = product.flash_discount_id ? flashDiscountMap.get(product.flash_discount_id) : null;
        const discountRule = product.discount_id ? discountMap.get(product.discount_id) : null;
        let price;
        let tax;
        let discount;
        let final_price;
        if (tiers.length > 0) {
            const totalBasePrice = (0, pricing_1.resolveTieredTotalBasePrice)(unitBasePrice, item.quantity, tiers);
            const totalPricing = (0, pricing_1.calculateProductPricing)(totalBasePrice, taxRule, flashRule, discountRule);
            price = totalPricing.price.toFixed(2);
            tax = totalPricing.tax.toFixed(2);
            discount = totalPricing.discount.toFixed(2);
            final_price = totalPricing.final_price.toFixed(2);
        }
        else {
            const unitPricing = (0, pricing_1.calculateProductPricing)(unitBasePrice, taxRule, flashRule, discountRule);
            const linePrice = (0, pricing_1.round2)(unitPricing.price * item.quantity);
            const lineTax = (0, pricing_1.round2)(unitPricing.tax * item.quantity);
            const lineDiscount = (0, pricing_1.round2)(unitPricing.discount * item.quantity);
            price = linePrice.toFixed(2);
            tax = lineTax.toFixed(2);
            discount = lineDiscount.toFixed(2);
            final_price = Math.max(0, (0, pricing_1.round2)(linePrice + lineTax - lineDiscount)).toFixed(2);
        }
        if (Number(item.price).toFixed(2) !== price ||
            Number(item.tax).toFixed(2) !== tax ||
            Number(item.discount).toFixed(2) !== discount ||
            Number(item.final_price).toFixed(2) !== final_price) {
            await db
                .update(schema_1.orderProduct)
                .set({ price, tax, discount, final_price })
                .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, item.id));
            hasChanges = true;
        }
    }
    if (idsToRemove.length > 0) {
        await db.delete(schema_1.orderProduct).where((0, drizzle_orm_1.inArray)(schema_1.orderProduct.id, idsToRemove));
    }
    if (hasChanges) {
        await recalculateOrderCart(db, cartId);
    }
    return { changed: hasChanges, removedCount: idsToRemove.length };
}
