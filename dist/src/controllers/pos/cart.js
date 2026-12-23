"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.addToPosCart = addToPosCart;
exports.getPosCart = getPosCart;
exports.updatePosCartItem = updatePosCartItem;
exports.deletePosCartItem = deletePosCartItem;
exports.setPosCartCustomer = setPosCartCustomer;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const helpers_1 = require("../../services/pos/helpers");
function sameSortedIds(a, b) {
    if (a.length !== b.length)
        return false;
    const sa = [...a].sort();
    const sb = [...b].sort();
    return sa.every((v, i) => v === sb[i]);
}
async function resolveBranchUnitPricing(db, branchId, productId, valueIds) {
    const [prod] = await db.select().from(schema_1.products).where((0, drizzle_orm_1.eq)(schema_1.products.id, productId)).limit(1);
    if (!prod)
        throw new Errors_1.NotFound("Product not found");
    if (prod.visibility === "online") {
        throw new Errors_1.BadRequest("Product is not available for POS");
    }
    const [bp] = await db
        .select()
        .from(schema_1.productBranchPrices)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productBranchPrices.branch_id, branchId), (0, drizzle_orm_1.eq)(schema_1.productBranchPrices.product_id, productId)))
        .limit(1);
    if (bp && !bp.active)
        throw new Errors_1.BadRequest("Product is inactive in this branch");
    const pvs = await db
        .select()
        .from(schema_1.productValues)
        .where((0, drizzle_orm_1.eq)(schema_1.productValues.product_id, productId));
    let matchedPv = null;
    if (pvs.length > 0) {
        matchedPv =
            pvs.find((pv) => {
                const parsed = (0, localization_1.parseJsonIfNeeded)(pv.value_ids);
                const ids = Array.isArray(parsed) ? parsed.map(String) : [];
                return sameSortedIds(ids, valueIds);
            }) ?? null;
        if (!matchedPv) {
            throw new Errors_1.BadRequest("value_ids does not match any variation of this product");
        }
    }
    else if (valueIds.length > 0) {
        throw new Errors_1.BadRequest("This product has no variations");
    }
    let unitBase = bp ? (0, helpers_1.toNum)(bp.price, 0) : (0, helpers_1.toNum)(prod.price, 0);
    if (matchedPv) {
        if (bp) {
            const [bpv] = await db
                .select()
                .from(schema_1.productBranchPriceValues)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productBranchPriceValues.product_branch_price_id, bp.id), (0, drizzle_orm_1.eq)(schema_1.productBranchPriceValues.product_value_id, matchedPv.id)))
                .limit(1);
            unitBase = bpv ? (0, helpers_1.toNum)(bpv.price, 0) : (0, helpers_1.toNum)(bp.price, 0);
        }
        else {
            unitBase = (0, helpers_1.toNum)(matchedPv.price, 0);
        }
    }
    const [discRow, taxRow] = await Promise.all([
        prod.discount_id
            ? db.select().from(schema_1.discounts).where((0, drizzle_orm_1.eq)(schema_1.discounts.id, prod.discount_id)).limit(1)
            : Promise.resolve([]),
        prod.tax_id
            ? db.select().from(schema_1.taxes).where((0, drizzle_orm_1.eq)(schema_1.taxes.id, prod.tax_id)).limit(1)
            : Promise.resolve([]),
    ]);
    let unitDisc = 0;
    if (discRow[0]) {
        const val = (0, helpers_1.toNum)(discRow[0].value, 0);
        unitDisc = discRow[0].type === "percentage" ? (0, helpers_1.round2)((unitBase * val) / 100) : (0, helpers_1.round2)(val);
        if (unitDisc > unitBase)
            unitDisc = unitBase;
    }
    const afterDisc = Math.max(0, (0, helpers_1.round2)(unitBase - unitDisc));
    let unitTax = 0;
    if (taxRow[0]) {
        const val = (0, helpers_1.toNum)(taxRow[0].value, 0);
        unitTax = taxRow[0].type === "percentage" ? (0, helpers_1.round2)((afterDisc * val) / 100) : (0, helpers_1.round2)(val);
    }
    const unitFinal = (0, helpers_1.round2)(afterDisc + unitTax);
    // Check branch stock
    const [stockRow] = await db
        .select()
        .from(schema_1.productStock)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productStock.branch_id, branchId), (0, drizzle_orm_1.eq)(schema_1.productStock.product_id, productId), matchedPv
        ? (0, drizzle_orm_1.eq)(schema_1.productStock.product_value_id, matchedPv.id)
        : (0, drizzle_orm_1.eq)(schema_1.productStock.product_value_id, null)))
        .limit(1);
    const availableQty = (0, helpers_1.toNum)(stockRow?.quantity, 0);
    return {
        product: prod,
        productValueId: matchedPv?.id ?? null,
        unitBase,
        unitDisc,
        unitTax,
        unitFinal,
        availableQty,
    };
}
async function recalcCartTotals(db, cartId) {
    const lines = await db
        .select()
        .from(schema_1.orderProduct)
        .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cartId));
    const price = (0, helpers_1.round2)(lines.reduce((s, l) => s + (0, helpers_1.toNum)(l.price, 0), 0));
    const discount = (0, helpers_1.round2)(lines.reduce((s, l) => s + (0, helpers_1.toNum)(l.discount, 0), 0));
    const tax = (0, helpers_1.round2)(lines.reduce((s, l) => s + (0, helpers_1.toNum)(l.tax, 0), 0));
    const final_price = (0, helpers_1.round2)(lines.reduce((s, l) => s + (0, helpers_1.toNum)(l.final_price, 0), 0));
    await db
        .update(schema_1.orderCart)
        .set({
        price: (0, helpers_1.toDecimalStr)(price, 2),
        discount: (0, helpers_1.toDecimalStr)(discount, 2),
        tax: (0, helpers_1.toDecimalStr)(tax, 2),
        final_price: (0, helpers_1.toDecimalStr)(final_price, 2),
    })
        .where((0, drizzle_orm_1.eq)(schema_1.orderCart.id, cartId));
}
async function formatCartResponse(db, uniqueKey, lang) {
    const [cart] = await db
        .select()
        .from(schema_1.orderCart)
        .where((0, drizzle_orm_1.eq)(schema_1.orderCart.unique_key, uniqueKey))
        .limit(1);
    if (!cart) {
        return { order_cart: null };
    }
    const lines = await db
        .select()
        .from(schema_1.orderProduct)
        .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cart.id));
    const prodIds = Array.from(new Set(lines.map((l) => l.product_id).filter(Boolean)));
    const bundleIds = Array.from(new Set(lines.map((l) => l.bundle_id).filter(Boolean)));
    const [prodRows, bundleRows] = await Promise.all([
        prodIds.length > 0
            ? db.select().from(schema_1.products).where((0, drizzle_orm_1.inArray)(schema_1.products.id, prodIds))
            : Promise.resolve([]),
        bundleIds.length > 0
            ? db.select().from(schema_1.bundles).where((0, drizzle_orm_1.inArray)(schema_1.bundles.id, bundleIds))
            : Promise.resolve([]),
    ]);
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    const bundleMap = new Map(bundleRows.map((b) => [b.id, b]));
    return {
        order_cart: {
            id: cart.id,
            price: (0, helpers_1.toNum)(cart.price, 0),
            discount: (0, helpers_1.toNum)(cart.discount, 0),
            tax: (0, helpers_1.toNum)(cart.tax, 0),
            final_price: (0, helpers_1.toNum)(cart.final_price, 0),
            customer_id: cart.customer_id ?? null,
            unique_key: cart.unique_key,
            order_products: lines.map((l) => {
                const p = l.product_id ? prodMap.get(l.product_id) : null;
                const b = l.bundle_id ? bundleMap.get(l.bundle_id) : null;
                return {
                    id: l.id,
                    product_id: l.product_id ?? null,
                    bundle_id: l.bundle_id ?? null,
                    name: p ? (0, localization_1.getLocalizedText)(p.name, lang) : b ? (0, localization_1.getLocalizedText)(b.name, lang) : "",
                    hasSerial: p ? Boolean(p.has_serial) : false,
                    image: p ? p.image : (b?.image ?? null),
                    quantity: l.quantity,
                    price: (0, helpers_1.toNum)(l.price, 0),
                    discount: (0, helpers_1.toNum)(l.discount, 0),
                    tax: (0, helpers_1.toNum)(l.tax, 0),
                    final_price: (0, helpers_1.toNum)(l.final_price, 0),
                    value_ids: Array.isArray(l.value_ids) ? l.value_ids : [],
                    values: [],
                    bundle: b ? { id: b.id, name: (0, localization_1.getLocalizedText)(b.name, lang) } : null,
                };
            }),
        },
    };
}
async function addToPosCart(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const branchId = req.cashier.branchId;
    const { product_id, bundle_id, value_ids, quantity, unique_key } = req.body;
    if (!product_id && !bundle_id) {
        throw new Errors_1.BadRequest("Either product_id or bundle_id is required");
    }
    let [cart] = await db
        .select()
        .from(schema_1.orderCart)
        .where((0, drizzle_orm_1.eq)(schema_1.orderCart.unique_key, unique_key))
        .limit(1);
    if (!cart) {
        const cartId = (0, crypto_1.randomUUID)();
        await db.insert(schema_1.orderCart).values({
            id: cartId,
            unique_key,
            price: "0.00",
            discount: "0.00",
            tax: "0.00",
            final_price: "0.00",
        });
        const [created] = await db.select().from(schema_1.orderCart).where((0, drizzle_orm_1.eq)(schema_1.orderCart.id, cartId)).limit(1);
        cart = created;
    }
    const valIds = Array.isArray(value_ids) ? value_ids : [];
    const qty = Math.trunc(Number(quantity));
    if (product_id) {
        const info = await resolveBranchUnitPricing(db, branchId, product_id, valIds);
        const existingLines = await db
            .select()
            .from(schema_1.orderProduct)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cart.id), (0, drizzle_orm_1.eq)(schema_1.orderProduct.product_id, product_id)));
        const match = existingLines.find((l) => sameSortedIds(Array.isArray(l.value_ids) ? l.value_ids : [], valIds));
        const nextQty = (match?.quantity ?? 0) + qty;
        if (info.availableQty < nextQty) {
            throw new Errors_1.ConflictError("Insufficient branch stock for requested quantity");
        }
        const linePrice = (0, helpers_1.round2)(info.unitBase * nextQty);
        const lineDisc = (0, helpers_1.round2)(info.unitDisc * nextQty);
        const lineTax = (0, helpers_1.round2)(info.unitTax * nextQty);
        const lineFinal = (0, helpers_1.round2)(info.unitFinal * nextQty);
        if (match) {
            await db
                .update(schema_1.orderProduct)
                .set({
                quantity: nextQty,
                price: (0, helpers_1.toDecimalStr)(linePrice, 2),
                discount: (0, helpers_1.toDecimalStr)(lineDisc, 2),
                tax: (0, helpers_1.toDecimalStr)(lineTax, 2),
                final_price: (0, helpers_1.toDecimalStr)(lineFinal, 2),
            })
                .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, match.id));
        }
        else {
            await db.insert(schema_1.orderProduct).values({
                id: (0, crypto_1.randomUUID)(),
                order_cart_id: cart.id,
                product_id,
                bundle_id: null,
                value_ids: valIds,
                quantity: nextQty,
                price: (0, helpers_1.toDecimalStr)(linePrice, 2),
                discount: (0, helpers_1.toDecimalStr)(lineDisc, 2),
                tax: (0, helpers_1.toDecimalStr)(lineTax, 2),
                final_price: (0, helpers_1.toDecimalStr)(lineFinal, 2),
            });
        }
    }
    else if (bundle_id) {
        const [b] = await db.select().from(schema_1.bundles).where((0, drizzle_orm_1.eq)(schema_1.bundles.id, bundle_id)).limit(1);
        if (!b || !b.status)
            throw new Errors_1.NotFound("Bundle not found");
        const unitPrice = (0, helpers_1.toNum)(b.price, 0);
        const unitTax = (0, helpers_1.toNum)(b.tax_val, 0);
        const linePrice = (0, helpers_1.round2)(unitPrice * qty);
        const lineTax = (0, helpers_1.round2)(unitTax * qty);
        const lineFinal = (0, helpers_1.round2)(linePrice + lineTax);
        await db.insert(schema_1.orderProduct).values({
            id: (0, crypto_1.randomUUID)(),
            order_cart_id: cart.id,
            product_id: null,
            bundle_id,
            value_ids: [],
            quantity: qty,
            price: (0, helpers_1.toDecimalStr)(linePrice, 2),
            discount: "0.00",
            tax: (0, helpers_1.toDecimalStr)(lineTax, 2),
            final_price: (0, helpers_1.toDecimalStr)(lineFinal, 2),
        });
    }
    await recalcCartTotals(db, cart.id);
    return (0, response_1.SuccessResponse)(res, await formatCartResponse(db, unique_key, lang), 200);
}
async function getPosCart(req, res) {
    const uniqueKey = typeof req.query.unique_key === "string" ? req.query.unique_key.trim() : "";
    if (!uniqueKey)
        throw new Errors_1.BadRequest("unique_key query parameter is required");
    const lang = (0, localization_1.extractLang)(req);
    return (0, response_1.SuccessResponse)(res, await formatCartResponse(req.db, uniqueKey, lang), 200);
}
async function updatePosCartItem(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const branchId = req.cashier.branchId;
    const { orderProductId } = req.params;
    const { unique_key, quantity } = req.body;
    const [cart] = await db
        .select()
        .from(schema_1.orderCart)
        .where((0, drizzle_orm_1.eq)(schema_1.orderCart.unique_key, unique_key))
        .limit(1);
    if (!cart)
        throw new Errors_1.NotFound("Cart not found");
    const [line] = await db
        .select()
        .from(schema_1.orderProduct)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, orderProductId), (0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cart.id)))
        .limit(1);
    if (!line)
        throw new Errors_1.NotFound("Cart item not found");
    const nextQty = Math.trunc(Number(quantity));
    if (line.product_id) {
        const valIds = Array.isArray(line.value_ids) ? line.value_ids : [];
        const info = await resolveBranchUnitPricing(db, branchId, line.product_id, valIds);
        if (info.availableQty < nextQty) {
            throw new Errors_1.ConflictError("Insufficient branch stock for requested quantity");
        }
        await db
            .update(schema_1.orderProduct)
            .set({
            quantity: nextQty,
            price: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)(info.unitBase * nextQty), 2),
            discount: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)(info.unitDisc * nextQty), 2),
            tax: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)(info.unitTax * nextQty), 2),
            final_price: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)(info.unitFinal * nextQty), 2),
        })
            .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, line.id));
    }
    else if (line.bundle_id) {
        const [b] = await db.select().from(schema_1.bundles).where((0, drizzle_orm_1.eq)(schema_1.bundles.id, line.bundle_id)).limit(1);
        const unitPrice = (0, helpers_1.toNum)(b?.price, 0);
        const unitTax = (0, helpers_1.toNum)(b?.tax_val, 0);
        await db
            .update(schema_1.orderProduct)
            .set({
            quantity: nextQty,
            price: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)(unitPrice * nextQty), 2),
            tax: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)(unitTax * nextQty), 2),
            final_price: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)((unitPrice + unitTax) * nextQty), 2),
        })
            .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, line.id));
    }
    await recalcCartTotals(db, cart.id);
    return (0, response_1.SuccessResponse)(res, await formatCartResponse(db, unique_key, lang), 200);
}
async function deletePosCartItem(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const uniqueKey = typeof req.query.unique_key === "string" ? req.query.unique_key.trim() : "";
    if (!uniqueKey)
        throw new Errors_1.BadRequest("unique_key query parameter is required");
    const [cart] = await db
        .select()
        .from(schema_1.orderCart)
        .where((0, drizzle_orm_1.eq)(schema_1.orderCart.unique_key, uniqueKey))
        .limit(1);
    if (!cart)
        throw new Errors_1.NotFound("Cart not found");
    await db
        .delete(schema_1.orderProduct)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, req.params.orderProductId), (0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cart.id)));
    await recalcCartTotals(db, cart.id);
    return (0, response_1.SuccessResponse)(res, await formatCartResponse(db, uniqueKey, lang), 200);
}
async function setPosCartCustomer(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { unique_key, customer_id } = req.body;
    const [cart] = await db
        .select()
        .from(schema_1.orderCart)
        .where((0, drizzle_orm_1.eq)(schema_1.orderCart.unique_key, unique_key))
        .limit(1);
    if (!cart)
        throw new Errors_1.NotFound("Cart not found");
    if (customer_id) {
        const [c] = await db
            .select({ id: schema_1.customers.id })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.eq)(schema_1.customers.id, customer_id))
            .limit(1);
        if (!c)
            throw new Errors_1.NotFound("Customer not found");
    }
    await db
        .update(schema_1.orderCart)
        .set({ customer_id: customer_id ?? null })
        .where((0, drizzle_orm_1.eq)(schema_1.orderCart.id, cart.id));
    return (0, response_1.SuccessResponse)(res, await formatCartResponse(db, unique_key, lang), 200);
}
