import { Request, Response } from "express";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import fs from "fs/promises";
import {
  addresses,
  cities,
  customers,
  orderCart,
  orderItems,
  orderProduct,
  orders,
  paymentMethods,
  products,
  zones,
} from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang } from "../../utils/localization";
import { findCartByOwner, resolveCartOwner } from "../../utils/cartOwner";
import { assertProductStock, findMatchingVariant, parseValueIds, round2 } from "../../utils/pricing";
import {
  applyStockDeductions,
  getLocalizedValueNames,
  StockDeduction,
  validateAndPriceBundleOrder,
} from "../../services/bundleOrderService";
import { syncCartWithLiveCatalog } from "../../services/cartSyncService";
import { recordTenantCheckoutOrder } from "../../services/orderLimitService";
import { notifyOrderConfirmed } from "../../services/orderConfirmationService";
import { generateUniqueOrderNumber } from "../../utils/orderNumber";
import {
  GatewayInitiationResult,
  initiateGatewayPayment,
  resolveGatewayName,
} from "../../services/paymentGatewayService";
import {
  BostaDeliveryResult,
  calculateBostaShippingPrice,
  createBostaDelivery,
  isBoostaShipping,
} from "../../services/boostaService";
import {
  findNearestBranchWithStock,
  isOnlineWithPosEnabled,
  NearestBranchResult,
} from "../../services/pos/onlineFulfillmentService";
import { adjustStockQuantity } from "../../services/pos/stockService";
import { writeStockMovement } from "../../services/pos/movementService";

async function cleanupUploadedFile(req: Request) {
  if (req.file?.path) {
    await fs.unlink(req.file.path).catch(() => undefined);
  }
}

function hasShippingValue(shiping: unknown): boolean {
  if (shiping === undefined || shiping === null || shiping === false || shiping === 0) {
    return false;
  }
  const normalized = String(shiping).trim().toLowerCase();
  return normalized !== "" && normalized !== "false" && normalized !== "0";
}

export async function checkout(req: Request, res: Response) {
  const db = req.db;

  try {
    const owner = await resolveCartOwner(req);
    const cart = await findCartByOwner(db, owner);

    if (!cart) {
      throw new BadRequest("Cart is empty");
    }

    const previousFinalPrice = round2(Number(cart.final_price) || 0);

    // Always sync cart items with live catalog prices, taxes, discounts, and stock before checkout
    const syncResult = await syncCartWithLiveCatalog(db, cart.id);

    const cartItems = await db
      .select()
      .from(orderProduct)
      .where(eq(orderProduct.order_cart_id, cart.id));

    if (cartItems.length === 0) {
      throw new BadRequest("Cart is empty");
    }

    if (syncResult.changed) {
      const [updatedCart] = await db
        .select({ final_price: orderCart.final_price })
        .from(orderCart)
        .where(eq(orderCart.id, cart.id))
        .limit(1);

      const newFinalPrice = round2(Number(updatedCart?.final_price) || 0);
      throw new BadRequest(
        `Prices or availability have changed (previous total: ${previousFinalPrice.toFixed(2)}, new total: ${newFinalPrice.toFixed(2)}). Your cart has been updated; please refresh your cart and try checkout again.`
      );
    }

    const lang = extractLang(req);
    const stockDeductions: StockDeduction[] = [];

    for (const item of cartItems) {
      if (item.bundle_id) {
        const bundleCheck = await validateAndPriceBundleOrder(
          db,
          item.bundle_id,
          item.quantity,
          lang
        );
        stockDeductions.push(...bundleCheck.deductions);
        continue;
      }

      if (!item.product_id) {
        throw new NotFound("Product not found");
      }

      const [product] = await db
        .select({
          id: products.id,
          name: products.name,
          stock: products.stock,
          related_stock: products.related_stock,
        })
        .from(products)
        .where(and(eq(products.id, item.product_id), eq(products.published, true)))
        .limit(1);

      if (!product) {
        throw new NotFound("Product not found");
      }

      const itemValueIds = parseValueIds(item.value_ids);
      let variantId: string | null = null;
      let variantQuantity: number | null = null;
      if (itemValueIds.length > 0) {
        const variant = await findMatchingVariant(db, item.product_id, itemValueIds);
        if (!variant) {
          throw new NotFound("Product variant not found");
        }
        variantId = variant.id;
        variantQuantity = variant.quantity;
      }

      const valueNames = await getLocalizedValueNames(db, itemValueIds, lang);

      assertProductStock({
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

    const {
      payment_method,
      payment_method_id,
      receipt,
      shiping,
      address_id,
      address,
      customer_name,
      customer_phone,
      customer_whats_app,
      wallet_phone,
    } = req.body as {
      payment_method: string;
      payment_method_id?: string | null;
      receipt?: string | null;
      shiping?: boolean | string | number | null;
      address_id?: string | null;
      address?: {
        city_id: string;
        zone_id: string;
        building_num: string;
        floor: string;
        address: string;
        street: string;
        lat?: number | null;
        lng?: number | null;
        additional_data?: string | null;
      } | null;
      customer_name?: string | null;
      customer_phone?: string | null;
      customer_whats_app?: string | null;
      wallet_phone?: string | null;
    };

    // 1. Validate shipping flag (price is always calculated server-side)
    const shippingEnabled = hasShippingValue(shiping);
    const resolvedShipping: string | null = shippingEnabled
      ? typeof shiping === "boolean"
        ? "true"
        : String(shiping).trim()
      : null;
    let resolvedShippingPrice = 0;

    // 2. Validate payment_method_id and receipt (required as file if payment_method_id has value)
    const normalizedPaymentMethodId = payment_method_id ? payment_method_id.trim() : null;
    let resolvedReceipt: string | null = null;

    if (normalizedPaymentMethodId) {
      const [pm] = await db
        .select({ id: paymentMethods.id })
        .from(paymentMethods)
        .where(eq(paymentMethods.id, normalizedPaymentMethodId))
        .limit(1);

      if (!pm) {
        throw new NotFound("Payment method not found");
      }

      if (!req.file) {
        throw new BadRequest("receipt file is required when payment_method_id is provided");
      }

      resolvedReceipt = typeof receipt === "string" && receipt.trim() ? receipt.trim() : null;
    }

    // 3. Resolve customer & address (authenticated vs guest)
    let resolvedAddressId = "";
    let resolvedCustomerId: string | null = null;
    let resolvedCustomerName: string | null = null;
    let resolvedCustomerPhone: string | null = null;
    let notificationCustomerName = "";
    let notificationCustomerPhone = "";
    let gatewayCustomerEmail: string | null = null;
    let gatewayCustomerPhone = "";
    let gatewayAddressInfo: {
      city_id: string;
      zone_id: string;
      building_num?: string | null;
      floor?: string | null;
      street?: string | null;
      address?: string | null;
      additional_data?: string | null;
    } = { city_id: "", zone_id: "" };
    let pendingGuestAddressInsert: {
      id: string;
      city_id: string;
      zone_id: string;
      building_num: string;
      floor: string;
      address: string;
      street: string;
      additional_data: string | null;
      lat: string | null;
      lng: string | null;
    } | null = null;
    const isGuest = !owner.isAuthenticated;
    let resolvedCustomerLat: number | null = null;
    let resolvedCustomerLng: number | null = null;

    if (owner.isAuthenticated) {
      if (!address_id) {
        throw new BadRequest("address_id is required");
      }

      const [existingAddr] = await db
        .select({
          id: addresses.id,
          city_id: addresses.city_id,
          zone_id: addresses.zone_id,
          building_num: addresses.building_num,
          floor: addresses.floor,
          street: addresses.street,
          address: addresses.address,
          additional_data: addresses.additional_data,
          lat: addresses.lat,
          lng: addresses.lng,
        })
        .from(addresses)
        .where(and(eq(addresses.id, address_id), eq(addresses.customer_id, owner.customerId!)))
        .limit(1);

      if (!existingAddr) {
        throw new NotFound("Address not found");
      }

      const [customerRow] = await db
        .select({
          id: customers.id,
          name: customers.name,
          phone: customers.phone,
          whats_app: customers.whats_app,
          email: customers.email,
        })
        .from(customers)
        .where(eq(customers.id, owner.customerId!))
        .limit(1);

      if (!customerRow) {
        throw new NotFound("Customer not found");
      }

      resolvedAddressId = existingAddr.id;
      resolvedCustomerId = customerRow.id;
      resolvedCustomerLat = existingAddr.lat !== null && existingAddr.lat !== undefined ? Number(existingAddr.lat) : null;
      resolvedCustomerLng = existingAddr.lng !== null && existingAddr.lng !== undefined ? Number(existingAddr.lng) : null;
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
    } else {
      const guestName = typeof customer_name === "string" ? customer_name.trim() : "";
      const guestPhone = typeof customer_phone === "string" ? customer_phone.trim() : "";
      const guestWhatsApp = typeof customer_whats_app === "string" ? customer_whats_app.trim() : "";

      if (!guestName || !guestPhone) {
        throw new BadRequest("customer_name and customer_phone are required for guest checkout");
      }

      if (!address) {
        throw new BadRequest("address object is required for guest checkout");
      }

      const [cityRow] = await db
        .select({ id: cities.id })
        .from(cities)
        .where(eq(cities.id, address.city_id))
        .limit(1);
      if (!cityRow) throw new NotFound("City not found");

      const [zoneRow] = await db
        .select({ id: zones.id })
        .from(zones)
        .where(eq(zones.id, address.zone_id))
        .limit(1);
      if (!zoneRow) throw new NotFound("Zone not found");

      const newAddressId = randomUUID();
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
      resolvedCustomerLat = address.lat !== undefined && address.lat !== null ? Number(address.lat) : null;
      resolvedCustomerLng = address.lng !== undefined && address.lng !== null ? Number(address.lng) : null;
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
      if (isBoostaShipping(resolvedShipping)) {
        const isCod = normalizedPaymentMethod.toLowerCase() === "cash";
        resolvedShippingPrice = await calculateBostaShippingPrice({
          db,
          cityId: gatewayAddressInfo.city_id,
          codAmount: isCod ? itemsFinalPrice : 0,
        });
      } else {
        const [zoneRow] = await db
          .select({ price: zones.price })
          .from(zones)
          .where(eq(zones.id, gatewayAddressInfo.zone_id))
          .limit(1);

        if (!zoneRow) {
          throw new NotFound("Zone not found");
        }
        resolvedShippingPrice = round2(Number(zoneRow.price) || 0);
      }
    }

    const totalPrice = round2(itemsPrice);
    const totalDiscount = round2(itemsDiscount);
    const totalTax = round2(itemsTax);
    const totalFinalPrice = round2(itemsFinalPrice + resolvedShippingPrice);

    // 5. Determine order status & initiate online payment gateway if applicable
    // Online gateway orders stay "faild" until payment is confirmed via callback.
    const gatewayName = resolveGatewayName(normalizedPaymentMethod);
    const orderStatus =
      normalizedPaymentMethodId || normalizedPaymentMethod.toLowerCase() === "cash"
        ? "pending"
        : "faild";

    const orderId = randomUUID();
    let gatewayResult: GatewayInitiationResult | null = null;
    let boostaResult: BostaDeliveryResult | null = null;

    if (gatewayName) {
      gatewayResult = await initiateGatewayPayment({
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

    if (orderStatus !== "faild" && isBoostaShipping(resolvedShipping)) {
      const totalItemsCount = cartItems.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
      const isCod = normalizedPaymentMethod.toLowerCase() === "cash";
      boostaResult = await createBostaDelivery({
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
      await db.insert(addresses).values({
        ...pendingGuestAddressInsert,
        customer_id: null,
      });
    }

    const orderNumber = await generateUniqueOrderNumber(db);

    // If onlineWithPos is enabled, resolve nearest active branch with sufficient stock for all items (including bundle items)
    let fulfilledBranch: NearestBranchResult | null = null;
    const onlineWithPosActive = await isOnlineWithPosEnabled(db);
    if (onlineWithPosActive && stockDeductions.length > 0) {
      const grouped = new Map<string, { productId: string; productValueId: string | null; quantity: number }>();
      for (const d of stockDeductions) {
        const key = `${d.productId}|${d.variantId ?? ""}`;
        const prev = grouped.get(key);
        if (prev) {
          prev.quantity += d.quantity;
        } else {
          grouped.set(key, {
            productId: d.productId,
            productValueId: d.variantId ?? null,
            quantity: d.quantity,
          });
        }
      }
      fulfilledBranch = await findNearestBranchWithStock(
        db,
        resolvedCustomerLat,
        resolvedCustomerLng,
        Array.from(grouped.values())
      );
      if (!fulfilledBranch) {
        throw new BadRequest("No active branch has sufficient stock to fulfill this order");
      }
    }

    await db.insert(orders).values({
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
      type: "online",
      branch_id: fulfilledBranch?.branchId ?? null,
      branch_name: fulfilledBranch?.branchName ?? null,
      receipt: resolvedReceipt,
      status: orderStatus,
      is_guest: isGuest,
      shiping: resolvedShipping,
      shiping_status: boostaResult ? "pickup_requested" : null,
      shipping_tracking_number: boostaResult?.tracking_number ?? null,
    });

    // 6. Move all OrderProduct items into OrderItems
    for (const item of cartItems) {
      await db.insert(orderItems).values({
        order_id: orderId,
        product_id: item.product_id ?? null,
        bundle_id: item.bundle_id ?? null,
        value_ids: parseValueIds(item.value_ids),
        quantity: item.quantity,
        price: item.price,
        discount: item.discount,
        tax: item.tax,
        final_price: item.final_price,
      });
    }

    // 6.1 Deduct stock from products & productValues (and from nearest branch stock when onlineWithPos is enabled)
    await applyStockDeductions(db, stockDeductions);
    if (fulfilledBranch) {
      for (const d of stockDeductions) {
        await adjustStockQuantity(db, {
          productId: d.productId,
          productValueId: d.variantId ?? null,
          branchId: fulfilledBranch.branchId,
          warehouseId: null,
          delta: -d.quantity,
          subdomain: req.subdomain,
        });
        await writeStockMovement(db, {
          productId: d.productId,
          productValueId: d.variantId ?? null,
          type: "sale",
          direction: "out",
          quantity: d.quantity,
          unitPrice: 0,
          total: 0,
          reference: orderNumber,
          branchId: fulfilledBranch.branchId,
          partyType: resolvedCustomerId ? "customer" : null,
          partyId: resolvedCustomerId,
          partyName: notificationCustomerName,
          serials: [],
          sourceType: "order",
          sourceId: orderId,
        });
      }
    }

    // 7. Clear the cart after order creation
    await db.delete(orderCart).where(eq(orderCart.id, cart.id));

    const [createdOrder] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    // 8 & 9. Record central order, notify admin, and emit socket events once order is active (non-"faild")
    if (orderStatus !== "faild" && createdOrder) {
      if (req.tenant?.id) {
        await recordTenantCheckoutOrder(req.tenant.id);
      }

      await notifyOrderConfirmed({
        db,
        subdomain: req.subdomain,
        order: createdOrder,
        customerName: notificationCustomerName,
        customerPhone: notificationCustomerPhone,
      });
    }

    return SuccessResponse(
      res,
      {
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
      },
      201
    );
  } catch (error) {
    await cleanupUploadedFile(req);
    throw error;
  }
}
