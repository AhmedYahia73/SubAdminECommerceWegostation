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
const bundleOrderService_1 = require("../../services/bundleOrderService");
const cartSyncService_1 = require("../../services/cartSyncService");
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
        bundle_id: schema_1.orderProduct.bundle_id,
        bundle_name: schema_1.bundles.name,
        bundle_image: schema_1.bundles.image,
        value_ids: schema_1.orderProduct.value_ids,
        quantity: schema_1.orderProduct.quantity,
        price: schema_1.orderProduct.price,
        discount: schema_1.orderProduct.discount,
        tax: schema_1.orderProduct.tax,
        final_price: schema_1.orderProduct.final_price,
    })
        .from(schema_1.orderProduct)
        .leftJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.orderProduct.product_id, schema_1.products.id))
        .leftJoin(schema_1.bundles, (0, drizzle_orm_1.eq)(schema_1.orderProduct.bundle_id, schema_1.bundles.id))
        .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cartId));
    const bundleIds = Array.from(new Set(items.map((item) => item.bundle_id).filter((id) => Boolean(id))));
    const bundleItemsRows = bundleIds.length > 0
        ? await db.select().from(schema_1.bundleItems).where((0, drizzle_orm_1.inArray)(schema_1.bundleItems.bundle_id, bundleIds))
        : [];
    const bundleProductIds = Array.from(new Set(bundleItemsRows.map((bi) => bi.product_id)));
    const allValueIds = Array.from(new Set([
        ...items.flatMap((item) => (0, pricing_1.parseValueIds)(item.value_ids)),
        ...bundleItemsRows.flatMap((bi) => (0, pricing_1.parseValueIds)(bi.values_ids)),
    ]));
    const [valueRows, bundleProductRows] = await Promise.all([
        allValueIds.length > 0
            ? db
                .select({ id: schema_1.values.id, name: schema_1.values.name })
                .from(schema_1.values)
                .where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValueIds))
            : Promise.resolve([]),
        bundleProductIds.length > 0
            ? db
                .select({ id: schema_1.products.id, name: schema_1.products.name })
                .from(schema_1.products)
                .where((0, drizzle_orm_1.inArray)(schema_1.products.id, bundleProductIds))
            : Promise.resolve([]),
    ]);
    const valueMap = new Map(valueRows.map((v) => [v.id, (0, localization_1.getLocalizedText)(v.name, lang)]));
    const bundleProductMap = new Map(bundleProductRows.map((p) => [p.id, (0, localization_1.getLocalizedText)(p.name, lang)]));
    const bundleItemsMap = new Map();
    for (const bi of bundleItemsRows) {
        const list = bundleItemsMap.get(bi.bundle_id) ?? [];
        list.push(bi);
        bundleItemsMap.set(bi.bundle_id, list);
    }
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
                const formattedBundle = item.bundle_id
                    ? {
                        id: item.bundle_id,
                        name: (0, localization_1.getLocalizedText)(item.bundle_name, lang),
                        bundle_items: (bundleItemsMap.get(item.bundle_id) ?? []).map((bi) => {
                            const biValIds = (0, pricing_1.parseValueIds)(bi.values_ids);
                            return {
                                id: bi.id,
                                product: {
                                    id: bi.product_id,
                                    name: bundleProductMap.get(bi.product_id) || "",
                                },
                                values: biValIds.map((vid) => ({
                                    id: vid,
                                    name: valueMap.get(vid) || "",
                                })),
                            };
                        }),
                    }
                    : null;
                return {
                    id: item.id,
                    product_id: item.product_id,
                    bundle_id: item.bundle_id,
                    name: item.bundle_id
                        ? (0, localization_1.getLocalizedText)(item.bundle_name, lang)
                        : (0, localization_1.getLocalizedText)(item.product_name, lang),
                    image: item.bundle_id ? item.bundle_image : item.product_image,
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
                    bundle: formattedBundle,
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
    if ((0, cartSyncService_1.isCartStale24h)(cart.updatedAt)) {
        await (0, cartSyncService_1.syncCartWithLiveCatalog)(db, cart.id);
    }
    const payload = await formatCartPayload(db, cart.id, lang);
    return (0, response_1.SuccessResponse)(res, payload, 200);
}
// 2. Add Item to OrderCart (computes price, discount, tax, final_price server-side)
async function addToCart(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const owner = await (0, cartOwner_1.resolveCartOwner)(req);
    const { product_id, bundle_id, value_ids = [], quantity = 1 } = req.body;
    let cart = await (0, cartOwner_1.findCartByOwner)(db, owner);
    let cartId = cart?.id;
    if (bundle_id) {
        const existingBundleRows = cartId
            ? await db
                .select()
                .from(schema_1.orderProduct)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cartId), (0, drizzle_orm_1.eq)(schema_1.orderProduct.bundle_id, bundle_id)))
                .limit(1)
            : [];
        const existingBundleMatch = existingBundleRows[0];
        const targetQty = existingBundleMatch ? existingBundleMatch.quantity + quantity : quantity;
        const computed = await (0, bundleOrderService_1.validateAndPriceBundleOrder)(db, bundle_id, targetQty, lang);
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
        if (existingBundleMatch) {
            await db
                .update(schema_1.orderProduct)
                .set({
                quantity: targetQty,
                price: computed.price,
                tax: computed.tax,
                discount: computed.discount,
                final_price: computed.final_price,
            })
                .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, existingBundleMatch.id));
        }
        else {
            await db.insert(schema_1.orderProduct).values({
                order_cart_id: cartId,
                product_id: null,
                bundle_id,
                value_ids: [],
                quantity: targetQty,
                price: computed.price,
                tax: computed.tax,
                discount: computed.discount,
                final_price: computed.final_price,
            });
        }
        await (0, cartSyncService_1.recalculateOrderCart)(db, cartId);
        const payload = await formatCartPayload(db, cartId, lang);
        return (0, response_1.SuccessResponse)(res, payload, 201);
    }
    const existingItems = cartId
        ? await db
            .select()
            .from(schema_1.orderProduct)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cartId), (0, drizzle_orm_1.eq)(schema_1.orderProduct.product_id, product_id)))
        : [];
    const existingMatch = existingItems.find((item) => (0, pricing_1.areValueIdSetsEqual)(item.value_ids, value_ids));
    const targetQty = existingMatch ? existingMatch.quantity + quantity : quantity;
    const computed = await (0, cartSyncService_1.computeOrderProductTotals)(db, product_id, value_ids, targetQty, lang);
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
    await (0, cartSyncService_1.recalculateOrderCart)(db, cartId);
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
    if (existing.bundle_id) {
        const computed = await (0, bundleOrderService_1.validateAndPriceBundleOrder)(db, existing.bundle_id, nextQty, lang);
        await db
            .update(schema_1.orderProduct)
            .set({
            quantity: nextQty,
            price: computed.price,
            tax: computed.tax,
            discount: computed.discount,
            final_price: computed.final_price,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.id, id));
        await (0, cartSyncService_1.recalculateOrderCart)(db, existing.order_cart_id);
        const payload = await formatCartPayload(db, existing.order_cart_id, lang);
        return (0, response_1.SuccessResponse)(res, payload, 200);
    }
    const nextValueIds = value_ids !== undefined ? value_ids : (0, pricing_1.parseValueIds)(existing.value_ids);
    const computed = await (0, cartSyncService_1.computeOrderProductTotals)(db, existing.product_id, nextValueIds, nextQty, lang);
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
    await (0, cartSyncService_1.recalculateOrderCart)(db, existing.order_cart_id);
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
    await (0, cartSyncService_1.recalculateOrderCart)(db, existing.order_cart_id);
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
