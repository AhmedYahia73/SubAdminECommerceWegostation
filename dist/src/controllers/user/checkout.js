"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkout = checkout;
const drizzle_orm_1 = require("drizzle-orm");
const crypto_1 = require("crypto");
const promises_1 = __importDefault(require("fs/promises"));
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const cartOwner_1 = require("../../utils/cartOwner");
const pricing_1 = require("../../utils/pricing");
const bundleOrderService_1 = require("../../services/bundleOrderService");
const cartSyncService_1 = require("../../services/cartSyncService");
const orderLimitService_1 = require("../../services/orderLimitService");
const orderConfirmationService_1 = require("../../services/orderConfirmationService");
const orderNumber_1 = require("../../utils/orderNumber");
const paymentGatewayService_1 = require("../../services/paymentGatewayService");
const boostaService_1 = require("../../services/boostaService");
async function cleanupUploadedFile(req) {
    if (req.file?.path) {
        await promises_1.default.unlink(req.file.path).catch(() => undefined);
    }
}
function hasShippingValue(shiping) {
    if (shiping === undefined || shiping === null || shiping === false || shiping === 0) {
        return false;
    }
    const normalized = String(shiping).trim().toLowerCase();
    return normalized !== "" && normalized !== "false" && normalized !== "0";
}
async function checkout(req, res) {
    const db = req.db;
    try {
        const owner = await (0, cartOwner_1.resolveCartOwner)(req);
        const cart = await (0, cartOwner_1.findCartByOwner)(db, owner);
        if (!cart) {
            throw new Errors_1.BadRequest("Cart is empty");
        }
        const previousFinalPrice = (0, pricing_1.round2)(Number(cart.final_price) || 0);
        // Always sync cart items with live catalog prices, taxes, discounts, and stock before checkout
        const syncResult = await (0, cartSyncService_1.syncCartWithLiveCatalog)(db, cart.id);
        const cartItems = await db
            .select()
            .from(schema_1.orderProduct)
            .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cart.id));
        if (cartItems.length === 0) {
            throw new Errors_1.BadRequest("Cart is empty");
        }
        if (syncResult.changed) {
            const [updatedCart] = await db
                .select({ final_price: schema_1.orderCart.final_price })
                .from(schema_1.orderCart)
                .where((0, drizzle_orm_1.eq)(schema_1.orderCart.id, cart.id))
                .limit(1);
            const newFinalPrice = (0, pricing_1.round2)(Number(updatedCart?.final_price) || 0);
            throw new Errors_1.BadRequest(`Prices or availability have changed (previous total: ${previousFinalPrice.toFixed(2)}, new total: ${newFinalPrice.toFixed(2)}). Your cart has been updated; please refresh your cart and try checkout again.`);
        }
        const lang = (0, localization_1.extractLang)(req);
        const stockDeductions = [];
        for (const item of cartItems) {
            if (item.bundle_id) {
                const bundleCheck = await (0, bundleOrderService_1.validateAndPriceBundleOrder)(db, item.bundle_id, item.quantity, lang);
                stockDeductions.push(...bundleCheck.deductions);
                continue;
            }
            if (!item.product_id) {
                throw new Errors_1.NotFound("Product not found");
            }
            const [product] = await db
                .select({
                id: schema_1.products.id,
                name: schema_1.products.name,
                stock: schema_1.products.stock,
                related_stock: schema_1.products.related_stock,
            })
                .from(schema_1.products)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, item.product_id), (0, drizzle_orm_1.eq)(schema_1.products.published, true)))
                .limit(1);
            if (!product) {
                throw new Errors_1.NotFound("Product not found");
            }
            const itemValueIds = (0, pricing_1.parseValueIds)(item.value_ids);
            let variantId = null;
            let variantQuantity = null;
            if (itemValueIds.length > 0) {
                const variant = await (0, pricing_1.findMatchingVariant)(db, item.product_id, itemValueIds);
                if (!variant) {
                    throw new Errors_1.NotFound("Product variant not found");
                }
                variantId = variant.id;
                variantQuantity = variant.quantity;
            }
            const valueNames = await (0, bundleOrderService_1.getLocalizedValueNames)(db, itemValueIds, lang);
            (0, pricing_1.assertProductStock)({
                productName: product.name,
                productStock: product.stock,
                relatedStock: product.related_stock,
                requestedQuantity: item.quantity,
                variantQuantity,
                valueNames,
                lang,
            });
            if (product.related_stock) {
                stockDeductions.push({
                    productId: product.id,
                    variantId,
                    quantity: item.quantity,
                });
            }
        }
        const { payment_method, payment_method_id, receipt, shiping, address_id, address, customer_name, customer_phone, customer_whats_app, wallet_phone, } = req.body;
        // 1. Validate shipping flag (price is always calculated server-side)
        const shippingEnabled = hasShippingValue(shiping);
        const resolvedShipping = shippingEnabled
            ? typeof shiping === "boolean"
                ? "true"
                : String(shiping).trim()
            : null;
        let resolvedShippingPrice = 0;
        // 2. Validate payment_method_id and receipt (required as file if payment_method_id has value)
        const normalizedPaymentMethodId = payment_method_id ? payment_method_id.trim() : null;
        let resolvedReceipt = null;
        if (normalizedPaymentMethodId) {
            const [pm] = await db
                .select({ id: schema_1.paymentMethods.id })
                .from(schema_1.paymentMethods)
                .where((0, drizzle_orm_1.eq)(schema_1.paymentMethods.id, normalizedPaymentMethodId))
                .limit(1);
            if (!pm) {
                throw new Errors_1.NotFound("Payment method not found");
            }
            if (!req.file) {
                throw new Errors_1.BadRequest("receipt file is required when payment_method_id is provided");
            }
            resolvedReceipt = typeof receipt === "string" && receipt.trim() ? receipt.trim() : null;
        }
        // 3. Resolve customer & address (authenticated vs guest)
        let resolvedAddressId = "";
        let resolvedCustomerId = null;
        let resolvedCustomerName = null;
        let resolvedCustomerPhone = null;
        let notificationCustomerName = "";
        let notificationCustomerPhone = "";
        let gatewayCustomerEmail = null;
        let gatewayCustomerPhone = "";
        let gatewayAddressInfo = { city_id: "", zone_id: "" };
        let pendingGuestAddressInsert = null;
        const isGuest = !owner.isAuthenticated;
        if (owner.isAuthenticated) {
            if (!address_id) {
                throw new Errors_1.BadRequest("address_id is required");
            }
            const [existingAddr] = await db
                .select({
                id: schema_1.addresses.id,
                city_id: schema_1.addresses.city_id,
                zone_id: schema_1.addresses.zone_id,
                building_num: schema_1.addresses.building_num,
                floor: schema_1.addresses.floor,
                street: schema_1.addresses.street,
                address: schema_1.addresses.address,
                additional_data: schema_1.addresses.additional_data,
            })
                .from(schema_1.addresses)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.addresses.id, address_id), (0, drizzle_orm_1.eq)(schema_1.addresses.customer_id, owner.customerId)))
                .limit(1);
            if (!existingAddr) {
                throw new Errors_1.NotFound("Address not found");
            }
            const [customerRow] = await db
                .select({
                id: schema_1.customers.id,
                name: schema_1.customers.name,
                phone: schema_1.customers.phone,
                whats_app: schema_1.customers.whats_app,
                email: schema_1.customers.email,
            })
                .from(schema_1.customers)
                .where((0, drizzle_orm_1.eq)(schema_1.customers.id, owner.customerId))
                .limit(1);
            if (!customerRow) {
                throw new Errors_1.NotFound("Customer not found");
            }
            resolvedAddressId = existingAddr.id;
            resolvedCustomerId = customerRow.id;
            // Must be null when authenticated since name & phone come from customer_id
            resolvedCustomerName = null;
            resolvedCustomerPhone = null;
            notificationCustomerName = customerRow.name;
            notificationCustomerPhone = customerRow.whats_app?.trim() || customerRow.phone;
            gatewayCustomerEmail = customerRow.email;
            gatewayCustomerPhone = customerRow.phone;
            gatewayAddressInfo = {
                city_id: existingAddr.city_id,
                zone_id: existingAddr.zone_id,
                building_num: existingAddr.building_num,
                floor: existingAddr.floor,
                street: existingAddr.street,
                address: existingAddr.address,
                additional_data: existingAddr.additional_data,
            };
        }
        else {
            const guestName = typeof customer_name === "string" ? customer_name.trim() : "";
            const guestPhone = typeof customer_phone === "string" ? customer_phone.trim() : "";
            const guestWhatsApp = typeof customer_whats_app === "string" ? customer_whats_app.trim() : "";
            if (!guestName || !guestPhone) {
                throw new Errors_1.BadRequest("customer_name and customer_phone are required for guest checkout");
            }
            if (!address) {
                throw new Errors_1.BadRequest("address object is required for guest checkout");
            }
            const [cityRow] = await db
                .select({ id: schema_1.cities.id })
                .from(schema_1.cities)
                .where((0, drizzle_orm_1.eq)(schema_1.cities.id, address.city_id))
                .limit(1);
            if (!cityRow)
                throw new Errors_1.NotFound("City not found");
            const [zoneRow] = await db
                .select({ id: schema_1.zones.id })
                .from(schema_1.zones)
                .where((0, drizzle_orm_1.eq)(schema_1.zones.id, address.zone_id))
                .limit(1);
            if (!zoneRow)
                throw new Errors_1.NotFound("Zone not found");
            const newAddressId = (0, crypto_1.randomUUID)();
            pendingGuestAddressInsert = {
                id: newAddressId,
                city_id: address.city_id,
                zone_id: address.zone_id,
                building_num: address.building_num,
                floor: address.floor,
                address: address.address,
                street: address.street,
                additional_data: address.additional_data ?? null,
                lat: address.lat !== undefined && address.lat !== null ? String(address.lat) : null,
                lng: address.lng !== undefined && address.lng !== null ? String(address.lng) : null,
            };
            resolvedAddressId = newAddressId;
            resolvedCustomerId = null;
            resolvedCustomerName = guestName;
            resolvedCustomerPhone = guestPhone;
            notificationCustomerName = guestName;
            notificationCustomerPhone = guestWhatsApp || guestPhone;
            gatewayCustomerPhone = guestPhone;
            gatewayAddressInfo = {
                city_id: address.city_id,
                zone_id: address.zone_id,
                building_num: address.building_num,
                floor: address.floor,
                street: address.street,
                address: address.address,
                additional_data: address.additional_data ?? null,
            };
        }
        // 4. Compute Order totals from OrderCart items
        let itemsPrice = 0;
        let itemsDiscount = 0;
        let itemsTax = 0;
        let itemsFinalPrice = 0;
        for (const item of cartItems) {
            itemsPrice += Number(item.price) || 0;
            itemsDiscount += Number(item.discount) || 0;
            itemsTax += Number(item.tax) || 0;
            itemsFinalPrice += Number(item.final_price) || 0;
        }
        const normalizedPaymentMethod = payment_method.trim();
        if (shippingEnabled) {
            if ((0, boostaService_1.isBoostaShipping)(resolvedShipping)) {
                const isCod = normalizedPaymentMethod.toLowerCase() === "cash";
                resolvedShippingPrice = await (0, boostaService_1.calculateBostaShippingPrice)({
                    db,
                    cityId: gatewayAddressInfo.city_id,
                    codAmount: isCod ? itemsFinalPrice : 0,
                });
            }
            else {
                const [zoneRow] = await db
                    .select({ price: schema_1.zones.price })
                    .from(schema_1.zones)
                    .where((0, drizzle_orm_1.eq)(schema_1.zones.id, gatewayAddressInfo.zone_id))
                    .limit(1);
                if (!zoneRow) {
                    throw new Errors_1.NotFound("Zone not found");
                }
                resolvedShippingPrice = (0, pricing_1.round2)(Number(zoneRow.price) || 0);
            }
        }
        const totalPrice = (0, pricing_1.round2)(itemsPrice);
        const totalDiscount = (0, pricing_1.round2)(itemsDiscount);
        const totalTax = (0, pricing_1.round2)(itemsTax);
        const totalFinalPrice = (0, pricing_1.round2)(itemsFinalPrice + resolvedShippingPrice);
        // 5. Determine order status & initiate online payment gateway if applicable
        // Online gateway orders stay "faild" until payment is confirmed via callback.
        const gatewayName = (0, paymentGatewayService_1.resolveGatewayName)(normalizedPaymentMethod);
        const orderStatus = normalizedPaymentMethodId || normalizedPaymentMethod.toLowerCase() === "cash"
            ? "pending"
            : "faild";
        const orderId = (0, crypto_1.randomUUID)();
        let gatewayResult = null;
        let boostaResult = null;
        if (gatewayName) {
            gatewayResult = await (0, paymentGatewayService_1.initiateGatewayPayment)({
                req,
                db,
                gateway: gatewayName,
                orderId,
                amount: totalFinalPrice,
                walletPhone: wallet_phone,
                customer: {
                    name: notificationCustomerName,
                    phone: gatewayCustomerPhone,
                    email: gatewayCustomerEmail,
                },
                address: gatewayAddressInfo,
            });
        }
        if (orderStatus !== "faild" && (0, boostaService_1.isBoostaShipping)(resolvedShipping)) {
            const totalItemsCount = cartItems.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
            const isCod = normalizedPaymentMethod.toLowerCase() === "cash";
            boostaResult = await (0, boostaService_1.createBostaDelivery)({
                db,
                orderId,
                codAmount: isCod ? totalFinalPrice : 0,
                itemsCount: totalItemsCount,
                receiver: {
                    name: notificationCustomerName,
                    phone: gatewayCustomerPhone,
                    email: gatewayCustomerEmail,
                },
                address: gatewayAddressInfo,
            });
        }
        if (pendingGuestAddressInsert) {
            await db.insert(schema_1.addresses).values({
                ...pendingGuestAddressInsert,
                customer_id: null,
            });
        }
        const orderNumber = await (0, orderNumber_1.generateUniqueOrderNumber)(db);
        await db.insert(schema_1.orders).values({
            id: orderId,
            order_number: orderNumber,
            price: totalPrice.toFixed(2),
            discount: totalDiscount.toFixed(2),
            tax: totalTax.toFixed(2),
            final_price: totalFinalPrice.toFixed(2),
            shiping_price: resolvedShippingPrice.toFixed(2),
            payment_method_id: normalizedPaymentMethodId,
            payment_method: normalizedPaymentMethod,
            transaction_id: gatewayResult?.transaction_id ?? null,
            customer_name: resolvedCustomerName,
            customer_phone: resolvedCustomerPhone,
            customer_id: resolvedCustomerId,
            address_id: resolvedAddressId,
            receipt: resolvedReceipt,
            status: orderStatus,
            is_guest: isGuest,
            shiping: resolvedShipping,
            shiping_status: boostaResult ? "pickup_requested" : null,
            shipping_tracking_number: boostaResult?.tracking_number ?? null,
        });
        // 6. Move all OrderProduct items into OrderItems
        for (const item of cartItems) {
            await db.insert(schema_1.orderItems).values({
                order_id: orderId,
                product_id: item.product_id ?? null,
                bundle_id: item.bundle_id ?? null,
                value_ids: (0, pricing_1.parseValueIds)(item.value_ids),
                quantity: item.quantity,
                price: item.price,
                discount: item.discount,
                tax: item.tax,
                final_price: item.final_price,
            });
        }
        // 6.1 Deduct stock from products & productValues
        await (0, bundleOrderService_1.applyStockDeductions)(db, stockDeductions);
        // 7. Clear the cart after order creation
        await db.delete(schema_1.orderCart).where((0, drizzle_orm_1.eq)(schema_1.orderCart.id, cart.id));
        const [createdOrder] = await db
            .select()
            .from(schema_1.orders)
            .where((0, drizzle_orm_1.eq)(schema_1.orders.id, orderId))
            .limit(1);
        // 8 & 9. Record central order, notify admin, and emit socket events once order is active (non-"faild")
        if (orderStatus !== "faild" && createdOrder) {
            if (req.tenant?.id) {
                await (0, orderLimitService_1.recordTenantCheckoutOrder)(req.tenant.id);
            }
            await (0, orderConfirmationService_1.notifyOrderConfirmed)({
                db,
                subdomain: req.subdomain,
                order: createdOrder,
                customerName: notificationCustomerName,
                customerPhone: notificationCustomerPhone,
            });
        }
        return (0, response_1.SuccessResponse)(res, {
            message: "Order placed successfully",
            payment_url: gatewayResult?.payment_url ?? null,
            boosta_delivery: boostaResult,
            order: {
                id: orderId,
                order_number: createdOrder?.order_number ?? null,
                price: totalPrice,
                discount: totalDiscount,
                tax: totalTax,
                final_price: totalFinalPrice,
                shiping_price: resolvedShippingPrice,
                payment_method_id: normalizedPaymentMethodId,
                payment_method: normalizedPaymentMethod,
                transaction_id: gatewayResult?.transaction_id ?? null,
                customer_name: resolvedCustomerName,
                customer_phone: resolvedCustomerPhone,
                customer_id: resolvedCustomerId,
                address_id: resolvedAddressId,
                receipt: resolvedReceipt,
                status: orderStatus,
                reject_reason: null,
                is_guest: isGuest,
                shiping: resolvedShipping,
                shiping_status: boostaResult ? "pickup_requested" : null,
                shipping_tracking_number: boostaResult?.tracking_number ?? null,
            },
        }, 201);
    }
    catch (error) {
        await cleanupUploadedFile(req);
        throw error;
    }
}
