"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCart = getCart;
exports.addToCart = addToCart;
exports.updateCartItem = updateCartItem;
exports.removeCartItem = removeCartItem;
exports.clearCart = clearCart;
const drizzle_orm_1 = require("drizzle-orm");
const crypto_1 = require("crypto");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const cartOwner_1 = require("../../utils/cartOwner");
const pricing_1 = require("../../utils/pricing");
async function findOwnedCartItem(db, itemId, owner) {
    const [existing] = await db
        .select()
        .from(schema_1.orderProduct)
        .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, itemId))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Cart item not found");
    const [cart] = await db
        .select()
        .from(schema_1.orderCart)
        .where((0, drizzle_orm_1.eq)(schema_1.orderCart.id, existing.order_cart_id))
        .limit(1);
    if (!cart)
        throw new Errors_1.NotFound("Order cart not found");
    (0, cartOwner_1.assertCartOwnership)(cart, owner);
    return existing;
}
async function computeOrderProductTotals(db, productId, valueIds, quantity) {
    const [product] = await db
        .select({
        id: schema_1.products.id,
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
    if (normalizedValueIds.length > 0) {
        const variant = await (0, pricing_1.findMatchingVariant)(db, productId, normalizedValueIds);
        if (!variant)
            throw new Errors_1.NotFound("Product variant not found");
        unitBasePrice = variant.price;
    }
    const { taxMap, discountMap, flashDiscountMap } = await (0, pricing_1.loadPricingMapsForProducts)(db, [product]);
    const unitPricing = (0, pricing_1.calculateProductPricing)(unitBasePrice, product.tax_id ? taxMap.get(product.tax_id) : null, product.flash_discount_id ? flashDiscountMap.get(product.flash_discount_id) : null, product.discount_id ? discountMap.get(product.discount_id) : null);
    const price = (0, pricing_1.round2)(unitPricing.price * quantity);
    const tax = (0, pricing_1.round2)(unitPricing.tax * quantity);
    const discount = (0, pricing_1.round2)(unitPricing.discount * quantity);
    const final_price = Math.max(0, (0, pricing_1.round2)(price + tax - discount));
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
async function formatCartPayload(db, cartId, lang) {
    const [cart] = await db.select().from(schema_1.orderCart).where((0, drizzle_orm_1.eq)(schema_1.orderCart.id, cartId)).limit(1);
    if (!cart)
        return null;
    const items = await db
        .select({
        id: schema_1.orderProduct.id,
        product_id: schema_1.orderProduct.product_id,
        product_name: schema_1.products.name,
        product_image: schema_1.products.image,
        value_ids: schema_1.orderProduct.value_ids,
        quantity: schema_1.orderProduct.quantity,
        price: schema_1.orderProduct.price,
        discount: schema_1.orderProduct.discount,
        tax: schema_1.orderProduct.tax,
        final_price: schema_1.orderProduct.final_price,
    })
        .from(schema_1.orderProduct)
        .innerJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.orderProduct.product_id, schema_1.products.id))
        .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cartId));
    const allValueIds = Array.from(new Set(items.flatMap((item) => (0, pricing_1.parseValueIds)(item.value_ids))));
    const valueRows = allValueIds.length > 0
        ? await db
            .select({ id: schema_1.values.id, name: schema_1.values.name })
            .from(schema_1.values)
            .where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValueIds))
        : [];
    const valueMap = new Map(valueRows.map((v) => [v.id, (0, localization_1.getLocalizedText)(v.name, lang)]));
    return {
        order_cart: {
            id: cart.id,
            price: Number(cart.price),
            discount: Number(cart.discount),
            tax: Number(cart.tax),
            final_price: Number(cart.final_price),
            customer_id: cart.customer_id,
            unique_key: cart.unique_key,
            order_products: items.map((item) => {
                const valIds = (0, pricing_1.parseValueIds)(item.value_ids);
                return {
                    id: item.id,
                    product_id: item.product_id,
                    name: (0, localization_1.getLocalizedText)(item.product_name, lang),
                    image: item.product_image,
                    quantity: item.quantity,
                    price: Number(item.price),
                    discount: Number(item.discount),
                    tax: Number(item.tax),
                    final_price: Number(item.final_price),
                    value_ids: valIds,
                    values: valIds.map((vid) => ({
                        id: vid,
                        name: valueMap.get(vid) || "",
                    })),
                };
            }),
        },
    };
}
// 1. Fetch OrderCart (with joined OrderProduct, localized name & values name)
async function getCart(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const owner = await (0, cartOwner_1.resolveCartOwner)(req);
    const cart = await (0, cartOwner_1.findCartByOwner)(db, owner);
    if (!cart) {
        return (0, response_1.SuccessResponse)(res, { order_cart: null }, 200);
    }
    const payload = await formatCartPayload(db, cart.id, lang);
    return (0, response_1.SuccessResponse)(res, payload, 200);
}
// 2. Add Item to OrderCart (computes price, discount, tax, final_price server-side)
async function addToCart(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const owner = await (0, cartOwner_1.resolveCartOwner)(req);
    const { product_id, value_ids = [], quantity = 1 } = req.body;
    let cart = await (0, cartOwner_1.findCartByOwner)(db, owner);
    let cartId = cart?.id;
    if (!cartId) {
        cartId = (0, crypto_1.randomUUID)();
        await db.insert(schema_1.orderCart).values({
            id: cartId,
            customer_id: owner.customerId,
            unique_key: owner.uniqueKey,
            price: "0.00",
            discount: "0.00",
            tax: "0.00",
            final_price: "0.00",
        });
    }
    const existingItems = await db
        .select()
        .from(schema_1.orderProduct)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cartId), (0, drizzle_orm_1.eq)(schema_1.orderProduct.product_id, product_id)));
    const existingMatch = existingItems.find((item) => (0, pricing_1.areValueIdSetsEqual)(item.value_ids, value_ids));
    const targetQty = existingMatch ? existingMatch.quantity + quantity : quantity;
    const computed = await computeOrderProductTotals(db, product_id, value_ids, targetQty);
    if (existingMatch) {
        await db
            .update(schema_1.orderProduct)
            .set({
            quantity: targetQty,
            price: computed.price,
            tax: computed.tax,
            discount: computed.discount,
            final_price: computed.final_price,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, existingMatch.id));
    }
    else {
        await db.insert(schema_1.orderProduct).values({
            order_cart_id: cartId,
            product_id,
            value_ids: computed.normalizedValueIds,
            quantity: targetQty,
            price: computed.price,
            tax: computed.tax,
            discount: computed.discount,
            final_price: computed.final_price,
        });
    }
    await recalculateOrderCart(db, cartId);
    const payload = await formatCartPayload(db, cartId, lang);
    return (0, response_1.SuccessResponse)(res, payload, 201);
}
// 3. Update OrderProduct in OrderCart (verifies ownership, recalculates server-side)
async function updateCartItem(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = (0, localization_1.extractLang)(req);
    const owner = await (0, cartOwner_1.resolveCartOwner)(req);
    const { quantity, value_ids } = req.body;
    const existing = await findOwnedCartItem(db, id, owner);
    const nextQty = quantity ?? existing.quantity;
    const nextValueIds = value_ids !== undefined ? value_ids : (0, pricing_1.parseValueIds)(existing.value_ids);
    const computed = await computeOrderProductTotals(db, existing.product_id, nextValueIds, nextQty);
    await db
        .update(schema_1.orderProduct)
        .set({
        quantity: nextQty,
        value_ids: computed.normalizedValueIds,
        price: computed.price,
        tax: computed.tax,
        discount: computed.discount,
        final_price: computed.final_price,
    })
        .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, id));
    await recalculateOrderCart(db, existing.order_cart_id);
    const payload = await formatCartPayload(db, existing.order_cart_id, lang);
    return (0, response_1.SuccessResponse)(res, payload, 200);
}
// 4. Delete OrderProduct from OrderCart (verifies ownership, recalculates cart totals)
async function removeCartItem(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = (0, localization_1.extractLang)(req);
    const owner = await (0, cartOwner_1.resolveCartOwner)(req);
    const existing = await findOwnedCartItem(db, id, owner);
    await db.delete(schema_1.orderProduct).where((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, id));
    await recalculateOrderCart(db, existing.order_cart_id);
    const payload = await formatCartPayload(db, existing.order_cart_id, lang);
    return (0, response_1.SuccessResponse)(res, payload, 200);
}
// 5. Delete entire OrderCart (verifies ownership)
async function clearCart(req, res) {
    const db = req.db;
    const owner = await (0, cartOwner_1.resolveCartOwner)(req);
    const cart = await (0, cartOwner_1.findCartByOwner)(db, owner);
    if (!cart)
        throw new Errors_1.NotFound("Order cart not found");
    await db.delete(schema_1.orderCart).where((0, drizzle_orm_1.eq)(schema_1.orderCart.id, cart.id));
    return (0, response_1.SuccessResponse)(res, { message: "Order cart deleted successfully" }, 200);
}
