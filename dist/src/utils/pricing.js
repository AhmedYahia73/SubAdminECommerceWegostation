"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.round2 = round2;
exports.isFlashDiscountActive = isFlashDiscountActive;
exports.calculateProductPricing = calculateProductPricing;
exports.parseValueIds = parseValueIds;
exports.normalizeValueIds = normalizeValueIds;
exports.areValueIdSetsEqual = areValueIdSetsEqual;
exports.loadPricingMapsForProducts = loadPricingMapsForProducts;
exports.findMatchingVariant = findMatchingVariant;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const localization_1 = require("./localization");
function round2(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}
function applyAmountRule(base, rule) {
    const amount = Number(rule.amount) || 0;
    if (rule.type === "percentage") {
        return base * (amount / 100);
    }
    if (rule.type === "value") {
        return amount;
    }
    return 0;
}
function isFlashDiscountActive(flashDiscount, now = new Date()) {
    if (!flashDiscount || !flashDiscount.status)
        return false;
    const start = new Date(flashDiscount.start_date);
    const end = new Date(flashDiscount.end_date);
    return now >= start && now <= end;
}
/**
 * Calculates product pricing:
 * 1. tax on base price (percentage of price, or fixed value)
 * 2. discount on (price + tax): active flashDiscount (now between start_date & end_date) takes priority over discount
 * 3. final_price = price + tax - discount
 */
function calculateProductPricing(basePriceInput, taxRule, flashDiscountRule, discountRule, now = new Date()) {
    const price = round2(Number(basePriceInput) || 0);
    const taxRaw = taxRule && taxRule.status ? applyAmountRule(price, taxRule) : 0;
    const tax = round2(taxRaw);
    const priceWithTax = price + tax;
    let discountRaw = 0;
    if (isFlashDiscountActive(flashDiscountRule, now)) {
        discountRaw = applyAmountRule(priceWithTax, flashDiscountRule);
    }
    else if (discountRule && discountRule.status) {
        discountRaw = applyAmountRule(priceWithTax, discountRule);
    }
    const discount = round2(discountRaw);
    const final_price = Math.max(0, round2(price + tax - discount));
    return {
        price,
        tax,
        discount,
        final_price,
    };
}
/**
 * Safely parses a JSON or array value_ids field into a clean string[] preserving order.
 */
function parseValueIds(valueIds) {
    const parsed = (0, localization_1.parseJsonIfNeeded)(valueIds);
    if (!Array.isArray(parsed))
        return [];
    return parsed.map((id) => String(id).trim()).filter(Boolean);
}
/**
 * Normalizes an array of value IDs for order-independent set comparison.
 */
function normalizeValueIds(valueIds) {
    return Array.from(new Set(parseValueIds(valueIds))).sort();
}
function areValueIdSetsEqual(a, b) {
    const normA = normalizeValueIds(a);
    const normB = normalizeValueIds(b);
    if (normA.length !== normB.length)
        return false;
    return normA.every((val, idx) => val === normB[idx]);
}
/**
 * Loads tax, discount, and flashDiscount lookup maps for a set of products.
 */
async function loadPricingMapsForProducts(db, productRows) {
    const taxIds = Array.from(new Set(productRows.map((p) => p.tax_id).filter((id) => Boolean(id))));
    const discountIds = Array.from(new Set(productRows.map((p) => p.discount_id).filter((id) => Boolean(id))));
    const flashDiscountIds = Array.from(new Set(productRows.map((p) => p.flash_discount_id).filter((id) => Boolean(id))));
    const [taxRows, discountRows, flashDiscountRows] = await Promise.all([
        taxIds.length > 0 ? db.select().from(schema_1.taxes).where((0, drizzle_orm_1.inArray)(schema_1.taxes.id, taxIds)) : Promise.resolve([]),
        discountIds.length > 0
            ? db.select().from(schema_1.discounts).where((0, drizzle_orm_1.inArray)(schema_1.discounts.id, discountIds))
            : Promise.resolve([]),
        flashDiscountIds.length > 0
            ? db.select().from(schema_1.flashDiscounts).where((0, drizzle_orm_1.inArray)(schema_1.flashDiscounts.id, flashDiscountIds))
            : Promise.resolve([]),
    ]);
    return {
        taxMap: new Map(taxRows.map((t) => [t.id, t])),
        discountMap: new Map(discountRows.map((d) => [d.id, d])),
        flashDiscountMap: new Map(flashDiscountRows.map((fd) => [fd.id, fd])),
    };
}
/**
 * Finds the matching variant in product_values for a given product_id and value_ids array.
 */
async function findMatchingVariant(db, productId, valueIds) {
    const variants = await db
        .select()
        .from(schema_1.productValues)
        .where((0, drizzle_orm_1.eq)(schema_1.productValues.product_id, productId));
    return variants.find((v) => areValueIdSetsEqual(v.value_ids, valueIds)) || null;
}
