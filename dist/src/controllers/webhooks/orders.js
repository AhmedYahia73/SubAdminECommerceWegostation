"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.webhookConfirmOrder = webhookConfirmOrder;
exports.webhookRejectOrder = webhookRejectOrder;
exports.webhookEditOrder = webhookEditOrder;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pricing_1 = require("../../utils/pricing");
function resolveWebhookOrderId(req) {
    const raw = (typeof req.query.id === "string" ? req.query.id : "") ||
        (typeof req.body?.order_id === "string" ? req.body.order_id : "") ||
        (typeof req.body?.id === "string" ? req.body.id : "");
    const trimmed = raw.trim();
    if (!trimmed) {
        throw new Errors_1.BadRequest("Order ID is required");
    }
    return trimmed;
}
function matchesProductName(productNameObj, searchName) {
    if (!productNameObj || !searchName)
        return false;
    const target = searchName.trim().toLowerCase();
    return Object.values(productNameObj).some((val) => {
        const candidate = String(val || "").trim().toLowerCase();
        return candidate === target || candidate.includes(target) || target.includes(candidate);
    });
}
async function findPublishedProductByName(db, productName) {
    const allPublished = await db
        .select({
        id: schema_1.products.id,
        name: schema_1.products.name,
        price: schema_1.products.price,
        tax_id: schema_1.products.tax_id,
        discount_id: schema_1.products.discount_id,
        flash_discount_id: schema_1.products.flash_discount_id,
    })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.eq)(schema_1.products.published, true));
    return allPublished.find((p) => matchesProductName(p.name, productName)) || null;
}
async function recalculateAndFormatOrder(db, orderId, shippingPrice) {
    const currentItems = await db
        .select({
        id: schema_1.orderItems.id,
        product_id: schema_1.orderItems.product_id,
        product_name: schema_1.products.name,
        quantity: schema_1.orderItems.quantity,
        price: schema_1.orderItems.price,
        discount: schema_1.orderItems.discount,
        tax: schema_1.orderItems.tax,
        final_price: schema_1.orderItems.final_price,
    })
        .from(schema_1.orderItems)
        .innerJoin(schema_1.products, (0, drizzle_orm_1.eq)(schema_1.orderItems.product_id, schema_1.products.id))
        .where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, orderId));
    let totalPrice = 0;
    let totalDiscount = 0;
    let totalTax = 0;
    let totalItemsFinal = 0;
    for (const item of currentItems) {
        totalPrice += Number(item.price) || 0;
        totalDiscount += Number(item.discount) || 0;
        totalTax += Number(item.tax) || 0;
        totalItemsFinal += Number(item.final_price) || 0;
    }
    const finalPrice = (0, pricing_1.round2)(totalItemsFinal + shippingPrice);
    await db
        .update(schema_1.orders)
        .set({
        price: (0, pricing_1.round2)(totalPrice).toFixed(2),
        discount: (0, pricing_1.round2)(totalDiscount).toFixed(2),
        tax: (0, pricing_1.round2)(totalTax).toFixed(2),
        final_price: finalPrice.toFixed(2),
    })
        .where((0, drizzle_orm_1.eq)(schema_1.orders.id, orderId));
    const formattedItems = currentItems.map((item) => ({
        id: item.id,
        product_id: item.product_id,
        name: (0, localization_1.getLocalizedText)(item.product_name, "ar"),
        quantity: item.quantity,
        price: item.quantity > 0 ? (0, pricing_1.round2)(Number(item.final_price) / item.quantity) : 0,
        total: (0, pricing_1.round2)(Number(item.final_price)),
    }));
    return { finalPrice, formattedItems };
}
async function webhookConfirmOrder(req, res) {
    const db = req.db;
    const orderId = resolveWebhookOrderId(req);
    const [existing] = await db
        .select({ id: schema_1.orders.id, status: schema_1.orders.status })
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.eq)(schema_1.orders.id, orderId))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Order not found");
    if (existing.status !== "pending") {
        throw new Errors_1.BadRequest("Only pending orders can be changed to confirmed");
    }
    await db
        .update(schema_1.orders)
        .set({ status: "confirmed", reject_reason: null })
        .where((0, drizzle_orm_1.eq)(schema_1.orders.id, orderId));
    return (0, response_1.SuccessResponse)(res, {
        message: "Order confirmed successfully",
        order_id: orderId,
        status: "confirmed",
    }, 200);
}
async function webhookRejectOrder(req, res) {
    const db = req.db;
    const orderId = resolveWebhookOrderId(req);
    const reason = typeof req.body?.reject_reason === "string" && req.body.reject_reason.trim()
        ? req.body.reject_reason.trim()
        : "Canceled by customer via WhatsApp";
    const [existing] = await db
        .select({ id: schema_1.orders.id, status: schema_1.orders.status })
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.eq)(schema_1.orders.id, orderId))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Order not found");
    if (existing.status !== "pending") {
        throw new Errors_1.BadRequest("Only pending orders can be changed to confirmed");
    }
    await db
        .update(schema_1.orders)
        .set({ status: "canceled", reject_reason: reason })
        .where((0, drizzle_orm_1.eq)(schema_1.orders.id, orderId));
    return (0, response_1.SuccessResponse)(res, {
        message: "Order canceled successfully",
        order_id: orderId,
        status: "canceled",
        reject_reason: reason,
    }, 200);
}
async function webhookEditOrder(req, res) {
    const db = req.db;
    const orderId = resolveWebhookOrderId(req);
    const edits = Array.isArray(req.body?.edits) ? req.body.edits : [];
    const snapshot = Array.isArray(req.body?.items_snapshot)
        ? req.body.items_snapshot
        : [];
    const [order] = await db
        .select({ id: schema_1.orders.id, status: schema_1.orders.status, shiping_price: schema_1.orders.shiping_price })
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.eq)(schema_1.orders.id, orderId))
        .limit(1);
    if (!order)
        throw new Errors_1.NotFound("Order not found");
    if (order.status !== "pending") {
        throw new Errors_1.BadRequest("Only pending orders can be edited");
    }
    const currentItems = await db
        .select()
        .from(schema_1.orderItems)
        .where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, orderId));
    const findTargetOrderItem = (itemIndex) => {
        if (!itemIndex || itemIndex < 1)
            return null;
        const snap = snapshot.find((s) => s.index === itemIndex) || snapshot[itemIndex - 1];
        if (snap?.platform_item_id) {
            const byId = currentItems.find((i) => i.id === snap.platform_item_id);
            if (byId)
                return byId;
        }
        if (snap?.product_id) {
            const byProduct = currentItems.find((i) => i.product_id === snap.product_id);
            if (byProduct)
                return byProduct;
        }
        return currentItems[itemIndex - 1] || null;
    };
    for (const edit of edits) {
        const action = edit.action || "";
        if (action === "remove_item") {
            const target = findTargetOrderItem(edit.item_index);
            if (target) {
                await db.delete(schema_1.orderItems).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orderItems.id, target.id), (0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, orderId)));
            }
            continue;
        }
        if (action === "update_quantity") {
            const target = findTargetOrderItem(edit.item_index);
            const newQty = Number(edit.new_quantity ?? edit.quantity ?? 0);
            if (target && newQty > 0 && target.quantity > 0) {
                const unitPrice = Number(target.price) / target.quantity;
                const unitDiscount = Number(target.discount) / target.quantity;
                const unitTax = Number(target.tax) / target.quantity;
                const unitFinal = Number(target.final_price) / target.quantity;
                await db
                    .update(schema_1.orderItems)
                    .set({
                    quantity: newQty,
                    price: (0, pricing_1.round2)(unitPrice * newQty).toFixed(2),
                    discount: (0, pricing_1.round2)(unitDiscount * newQty).toFixed(2),
                    tax: (0, pricing_1.round2)(unitTax * newQty).toFixed(2),
                    final_price: (0, pricing_1.round2)(unitFinal * newQty).toFixed(2),
                })
                    .where((0, drizzle_orm_1.eq)(schema_1.orderItems.id, target.id));
            }
            continue;
        }
        if (action === "add_item" && edit.product_name) {
            const qty = Math.max(1, Number(edit.quantity ?? 1));
            const matched = await findPublishedProductByName(db, edit.product_name);
            if (matched) {
                const { taxMap, discountMap, flashDiscountMap } = await (0, pricing_1.loadPricingMapsForProducts)(db, [matched]);
                const pricing = (0, pricing_1.calculateProductPricing)(matched.price, matched.tax_id ? taxMap.get(matched.tax_id) : null, matched.flash_discount_id ? flashDiscountMap.get(matched.flash_discount_id) : null, matched.discount_id ? discountMap.get(matched.discount_id) : null);
                await db.insert(schema_1.orderItems).values({
                    order_id: orderId,
                    product_id: matched.id,
                    value_ids: [],
                    quantity: qty,
                    price: (0, pricing_1.round2)(pricing.price * qty).toFixed(2),
                    discount: (0, pricing_1.round2)(pricing.discount * qty).toFixed(2),
                    tax: (0, pricing_1.round2)(pricing.tax * qty).toFixed(2),
                    final_price: (0, pricing_1.round2)(pricing.final_price * qty).toFixed(2),
                });
            }
            continue;
        }
        if (action === "replace_item" && edit.product_name) {
            const target = findTargetOrderItem(edit.item_index);
            const qty = Math.max(1, Number(edit.quantity ?? edit.new_quantity ?? 1));
            const matched = await findPublishedProductByName(db, edit.product_name);
            if (target && matched) {
                const { taxMap, discountMap, flashDiscountMap } = await (0, pricing_1.loadPricingMapsForProducts)(db, [matched]);
                const pricing = (0, pricing_1.calculateProductPricing)(matched.price, matched.tax_id ? taxMap.get(matched.tax_id) : null, matched.flash_discount_id ? flashDiscountMap.get(matched.flash_discount_id) : null, matched.discount_id ? discountMap.get(matched.discount_id) : null);
                await db
                    .update(schema_1.orderItems)
                    .set({
                    product_id: matched.id,
                    value_ids: [],
                    quantity: qty,
                    price: (0, pricing_1.round2)(pricing.price * qty).toFixed(2),
                    discount: (0, pricing_1.round2)(pricing.discount * qty).toFixed(2),
                    tax: (0, pricing_1.round2)(pricing.tax * qty).toFixed(2),
                    final_price: (0, pricing_1.round2)(pricing.final_price * qty).toFixed(2),
                })
                    .where((0, drizzle_orm_1.eq)(schema_1.orderItems.id, target.id));
            }
        }
    }
    const { finalPrice, formattedItems } = await recalculateAndFormatOrder(db, orderId, Number(order.shiping_price) || 0);
    return (0, response_1.SuccessResponse)(res, {
        message: "Order edited successfully",
        order_id: orderId,
        total: finalPrice,
        items: formattedItems,
    }, 200);
}
