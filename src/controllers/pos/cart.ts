import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  bundleBranchPrices,
  bundleItems,
  bundles,
  customers,
  discounts,
  orderCart,
  orderProduct,
  productBranchPrices,
  productBranchPriceValues,
  products,
  productStock,
  productValues,
  taxes,
} from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { round2, toDecimalStr, toNum } from "../../services/pos/helpers";
import { resolvePosBranchPricingRules } from "../../services/pos/posPricingService";

function sameSortedIds(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
}

async function resolveBranchUnitPricing(
  db: Request["db"],
  branchId: string,
  productId: string,
  valueIds: string[]
) {
  const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!prod) throw new NotFound("Product not found");
  if (prod.visibility === "online") {
    throw new BadRequest("Product is not available for POS");
  }

  const [bp] = await db
    .select()
    .from(productBranchPrices)
    .where(
      and(
        eq(productBranchPrices.branch_id, branchId),
        eq(productBranchPrices.product_id, productId)
      )
    )
    .limit(1);
  if (bp && !bp.active) throw new BadRequest("Product is inactive in this branch");

  const pvs = await db
    .select()
    .from(productValues)
    .where(eq(productValues.product_id, productId));

  let matchedPv: typeof productValues.$inferSelect | null = null;
  if (pvs.length > 0) {
    matchedPv =
      pvs.find((pv) => {
        const parsed = parseJsonIfNeeded(pv.value_ids);
        const ids = Array.isArray(parsed) ? parsed.map(String) : [];
        return sameSortedIds(ids, valueIds);
      }) ?? null;
    if (!matchedPv) {
      throw new BadRequest("value_ids does not match any variation of this product");
    }
  } else if (valueIds.length > 0) {
    throw new BadRequest("This product has no variations");
  }

  let unitBase = bp ? toNum(bp.price, 0) : toNum(prod.price, 0);
  if (matchedPv) {
    if (bp) {
      const [bpv] = await db
        .select()
        .from(productBranchPriceValues)
        .where(
          and(
            eq(productBranchPriceValues.product_branch_price_id, bp.id),
            eq(productBranchPriceValues.product_value_id, matchedPv.id)
          )
        )
        .limit(1);
      unitBase = bpv ? toNum(bpv.price, 0) : toNum(bp.price, 0);
    } else {
      unitBase = toNum(matchedPv.price, 0);
    }
  }

  const [discRow, taxRow, posRules] = await Promise.all([
    prod.discount_id
      ? db.select().from(discounts).where(eq(discounts.id, prod.discount_id)).limit(1)
      : Promise.resolve([]),
    prod.tax_id
      ? db.select().from(taxes).where(eq(taxes.id, prod.tax_id)).limit(1)
      : Promise.resolve([]),
    resolvePosBranchPricingRules(db, branchId),
  ]);

  const effectiveDisc = posRules.posDiscountByProductId.get(productId) ?? discRow[0] ?? null;
  const effectiveTax = posRules.posTaxByProductId.get(productId) ?? taxRow[0] ?? null;

  let unitDisc = 0;
  if (effectiveDisc) {
    const val = toNum(effectiveDisc.amount, 0);
    unitDisc = effectiveDisc.type === "percentage" ? round2((unitBase * val) / 100) : round2(val);
    if (unitDisc > unitBase) unitDisc = unitBase;
  }
  const afterDisc = Math.max(0, round2(unitBase - unitDisc));
  let unitTax = 0;
  if (effectiveTax) {
    const val = toNum(effectiveTax.amount, 0);
    unitTax = effectiveTax.type === "percentage" ? round2((afterDisc * val) / 100) : round2(val);
  }
  const unitFinal = round2(afterDisc + unitTax);

  // Check branch stock
  const [stockRow] = await db
    .select()
    .from(productStock)
    .where(
      and(
        eq(productStock.branch_id, branchId),
        eq(productStock.product_id, productId),
        matchedPv
          ? eq(productStock.product_value_id, matchedPv.id)
          : isNull(productStock.product_value_id)
      )
    )
    .limit(1);

  const availableQty = toNum(stockRow?.quantity, 0);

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

async function assertBundleBranchStock(
  db: Request["db"],
  branchId: string,
  bundleId: string,
  requestedQty: number
) {
  const bItems = await db
    .select()
    .from(bundleItems)
    .where(eq(bundleItems.bundle_id, bundleId));

  if (bItems.length === 0) {
    throw new ConflictError("Bundle has no items and is out of stock");
  }

  for (const bi of bItems) {
    const pvs = await db
      .select()
      .from(productValues)
      .where(eq(productValues.product_id, bi.product_id));

    let biPvId: string | null = null;
    if (pvs.length > 0) {
      const parsedBiVals = parseJsonIfNeeded(bi.values_ids);
      const biValIds = Array.isArray(parsedBiVals) ? parsedBiVals.map(String) : [];
      const foundPv =
        biValIds.length > 0
          ? pvs.find((pv) => {
              const parsed = parseJsonIfNeeded(pv.value_ids);
              return sameSortedIds(Array.isArray(parsed) ? parsed.map(String) : [], biValIds);
            })
          : pvs[0];
      biPvId = foundPv?.id ?? null;
    }

    const [stockRow] = await db
      .select()
      .from(productStock)
      .where(
        and(
          eq(productStock.branch_id, branchId),
          eq(productStock.product_id, bi.product_id),
          biPvId ? eq(productStock.product_value_id, biPvId) : isNull(productStock.product_value_id)
        )
      )
      .limit(1);

    const available = toNum(stockRow?.quantity, 0);
    if (available < requestedQty) {
      throw new ConflictError("Insufficient branch stock for bundle");
    }
  }
}

async function recalcCartTotals(db: Request["db"], cartId: string) {
  const lines = await db
    .select()
    .from(orderProduct)
    .where(eq(orderProduct.order_cart_id, cartId));

  const price = round2(lines.reduce((s, l) => s + toNum(l.price, 0), 0));
  const discount = round2(lines.reduce((s, l) => s + toNum(l.discount, 0), 0));
  const tax = round2(lines.reduce((s, l) => s + toNum(l.tax, 0), 0));
  const final_price = round2(lines.reduce((s, l) => s + toNum(l.final_price, 0), 0));

  await db
    .update(orderCart)
    .set({
      price: toDecimalStr(price, 2),
      discount: toDecimalStr(discount, 2),
      tax: toDecimalStr(tax, 2),
      final_price: toDecimalStr(final_price, 2),
    })
    .where(eq(orderCart.id, cartId));
}

async function formatCartResponse(
  db: Request["db"],
  branchId: string,
  uniqueKey: string,
  lang: string
) {
  const [cart] = await db
    .select()
    .from(orderCart)
    .where(eq(orderCart.unique_key, uniqueKey))
    .limit(1);

  if (!cart) {
    return { order_cart: null };
  }

  const lines = await db
    .select()
    .from(orderProduct)
    .where(eq(orderProduct.order_cart_id, cart.id));

  const prodIds = Array.from(new Set(lines.map((l) => l.product_id).filter(Boolean) as string[]));
  const bundleIds = Array.from(new Set(lines.map((l) => l.bundle_id).filter(Boolean) as string[]));

  const [prodRows, bundleRows, custRow, pvRows, stockRows, bItemRows] = await Promise.all([
    prodIds.length > 0
      ? db.select().from(products).where(inArray(products.id, prodIds))
      : Promise.resolve([]),
    bundleIds.length > 0
      ? db.select().from(bundles).where(inArray(bundles.id, bundleIds))
      : Promise.resolve([]),
    cart.customer_id
      ? db.select().from(customers).where(eq(customers.id, cart.customer_id)).limit(1)
      : Promise.resolve([]),
    prodIds.length > 0
      ? db.select().from(productValues).where(inArray(productValues.product_id, prodIds))
      : Promise.resolve([]),
    db.select().from(productStock).where(eq(productStock.branch_id, branchId)),
    bundleIds.length > 0
      ? db.select().from(bundleItems).where(inArray(bundleItems.bundle_id, bundleIds))
      : Promise.resolve([]),
  ]);

  const prodMap = new Map(prodRows.map((p) => [p.id, p]));
  const bundleMap = new Map(bundleRows.map((b) => [b.id, b]));
  const stockByKey = new Map(
    stockRows.map((s) => [`${s.product_id}|${s.product_value_id ?? ""}`, toNum(s.quantity, 0)])
  );
  const branchTotalByProd = new Map<string, number>();
  for (const s of stockRows) {
    branchTotalByProd.set(
      s.product_id,
      (branchTotalByProd.get(s.product_id) ?? 0) + toNum(s.quantity, 0)
    );
  }
  const pvByProd = new Map<string, typeof pvRows>();
  for (const pv of pvRows) {
    const arr = pvByProd.get(pv.product_id) ?? [];
    arr.push(pv);
    pvByProd.set(pv.product_id, arr);
  }
  const bItemsByBundle = new Map<string, typeof bItemRows>();
  for (const bi of bItemRows) {
    const arr = bItemsByBundle.get(bi.bundle_id) ?? [];
    arr.push(bi);
    bItemsByBundle.set(bi.bundle_id, arr);
  }

  const cRow = custRow[0] ?? null;

  return {
    order_cart: {
      id: cart.id,
      price: toNum(cart.price, 0),
      discount: toNum(cart.discount, 0),
      tax: toNum(cart.tax, 0),
      final_price: toNum(cart.final_price, 0),
      customer_id: cart.customer_id ?? null,
      customer: cRow
        ? {
            id: cRow.id,
            name: cRow.name,
            phone: cRow.phone,
            allowDue: Boolean(cRow.allow_due),
            allowInstallment: Boolean(cRow.allow_installment),
          }
        : null,
      unique_key: cart.unique_key,
      order_products: lines.map((l) => {
        const p = l.product_id ? prodMap.get(l.product_id) : null;
        const b = l.bundle_id ? bundleMap.get(l.bundle_id) : null;
        const parsedVals = parseJsonIfNeeded(l.value_ids);
        const valIds = Array.isArray(parsedVals) ? parsedVals.map(String) : [];

        let availableStock = 0;
        if (l.product_id) {
          const pvs = pvByProd.get(l.product_id) ?? [];
          if (pvs.length > 0) {
            const matched = pvs.find((pv) => {
              const pvVals = parseJsonIfNeeded(pv.value_ids);
              return sameSortedIds(Array.isArray(pvVals) ? pvVals.map(String) : [], valIds);
            });
            availableStock = matched ? (stockByKey.get(`${l.product_id}|${matched.id}`) ?? 0) : 0;
          } else {
            availableStock = stockByKey.get(`${l.product_id}|`) ?? 0;
          }
        } else if (l.bundle_id) {
          const bis = bItemsByBundle.get(l.bundle_id) ?? [];
          availableStock =
            bis.length === 0
              ? 0
              : Math.min(...bis.map((bi) => Math.floor(branchTotalByProd.get(bi.product_id) ?? 0)));
        }

        return {
          id: l.id,
          product_id: l.product_id ?? null,
          bundle_id: l.bundle_id ?? null,
          name: p ? getLocalizedText(p.name, lang) : b ? getLocalizedText(b.name, lang) : "",
          hasSerial: p ? Boolean(p.has_serial) : false,
          availableStock: Math.max(0, availableStock),
          image: p ? p.image : (b?.image ?? null),
          quantity: l.quantity,
          price: toNum(l.price, 0),
          discount: toNum(l.discount, 0),
          tax: toNum(l.tax, 0),
          final_price: toNum(l.final_price, 0),
          value_ids: valIds,
          values: [],
          bundle: b ? { id: b.id, name: getLocalizedText(b.name, lang) } : null,
        };
      }),
    },
  };
}

export async function addToPosCart(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req) || "en";
  const branchId = req.cashier!.branchId!;
  const { product_id, bundle_id, value_ids, quantity, unique_key } = req.body as {
    product_id?: string | null;
    bundle_id?: string | null;
    value_ids?: string[];
    quantity: number;
    unique_key: string;
  };

  if (!product_id && !bundle_id) {
    throw new BadRequest("Either product_id or bundle_id is required");
  }

  let [cart] = await db
    .select()
    .from(orderCart)
    .where(eq(orderCart.unique_key, unique_key))
    .limit(1);

  if (!cart) {
    const cartId = randomUUID();
    await db.insert(orderCart).values({
      id: cartId,
      unique_key,
      price: "0.00",
      discount: "0.00",
      tax: "0.00",
      final_price: "0.00",
    });
    const [created] = await db.select().from(orderCart).where(eq(orderCart.id, cartId)).limit(1);
    cart = created;
  }

  const valIds = Array.isArray(value_ids) ? value_ids : [];
  const qty = Math.trunc(Number(quantity));

  if (product_id) {
    const info = await resolveBranchUnitPricing(db, branchId, product_id, valIds);

    const existingLines = await db
      .select()
      .from(orderProduct)
      .where(
        and(eq(orderProduct.order_cart_id, cart.id), eq(orderProduct.product_id, product_id))
      );

    const match = existingLines.find((l) => {
      const parsed = parseJsonIfNeeded(l.value_ids);
      return sameSortedIds(Array.isArray(parsed) ? parsed.map(String) : [], valIds);
    });

    const nextQty = (match?.quantity ?? 0) + qty;
    if (info.availableQty < nextQty) {
      throw new ConflictError("Insufficient branch stock for requested quantity");
    }

    const linePrice = round2(info.unitBase * nextQty);
    const lineDisc = round2(info.unitDisc * nextQty);
    const lineTax = round2(info.unitTax * nextQty);
    const lineFinal = round2(info.unitFinal * nextQty);

    if (match) {
      await db
        .update(orderProduct)
        .set({
          quantity: nextQty,
          price: toDecimalStr(linePrice, 2),
          discount: toDecimalStr(lineDisc, 2),
          tax: toDecimalStr(lineTax, 2),
          final_price: toDecimalStr(lineFinal, 2),
        })
        .where(eq(orderProduct.id, match.id));
    } else {
      await db.insert(orderProduct).values({
        id: randomUUID(),
        order_cart_id: cart.id,
        product_id,
        bundle_id: null,
        value_ids: valIds,
        quantity: nextQty,
        price: toDecimalStr(linePrice, 2),
        discount: toDecimalStr(lineDisc, 2),
        tax: toDecimalStr(lineTax, 2),
        final_price: toDecimalStr(lineFinal, 2),
      });
    }
  } else if (bundle_id) {
    const [b] = await db.select().from(bundles).where(eq(bundles.id, bundle_id)).limit(1);
    if (!b || !b.status) throw new NotFound("Bundle not found");

    const [bbp] = await db
      .select()
      .from(bundleBranchPrices)
      .where(
        and(
          eq(bundleBranchPrices.branch_id, branchId),
          eq(bundleBranchPrices.bundle_id, bundle_id)
        )
      )
      .limit(1);
    if (bbp && !bbp.active) throw new BadRequest("Bundle is inactive in this branch");

    const existingBundles = await db
      .select()
      .from(orderProduct)
      .where(and(eq(orderProduct.order_cart_id, cart.id), eq(orderProduct.bundle_id, bundle_id)))
      .limit(1);
    const existingBundleLine = existingBundles[0];
    const nextQty = (existingBundleLine?.quantity ?? 0) + qty;

    await assertBundleBranchStock(db, branchId, bundle_id, nextQty);

    const unitPrice = bbp ? toNum(bbp.price, 0) : toNum(b.price, 0);
    const { posTaxByBundleId } = await resolvePosBranchPricingRules(db, branchId);
    const posBundleTax = posTaxByBundleId.get(bundle_id) ?? null;
    let unitTax = 0;
    if (posBundleTax) {
      const val = toNum(posBundleTax.amount, 0);
      unitTax = posBundleTax.type === "percentage" ? round2((unitPrice * val) / 100) : round2(val);
    } else if (b.tax_id) {
      const [tRow] = await db.select().from(taxes).where(eq(taxes.id, b.tax_id)).limit(1);
      if (tRow) {
        const val = toNum(tRow.amount, 0);
        unitTax = tRow.type === "percentage" ? round2((unitPrice * val) / 100) : round2(val);
      }
    }
    const linePrice = round2(unitPrice * nextQty);
    const lineTax = round2(unitTax * nextQty);
    const lineFinal = round2(linePrice + lineTax);

    if (existingBundleLine) {
      await db
        .update(orderProduct)
        .set({
          quantity: nextQty,
          price: toDecimalStr(linePrice, 2),
          tax: toDecimalStr(lineTax, 2),
          final_price: toDecimalStr(lineFinal, 2),
        })
        .where(eq(orderProduct.id, existingBundleLine.id));
    } else {
      await db.insert(orderProduct).values({
        id: randomUUID(),
        order_cart_id: cart.id,
        product_id: null,
        bundle_id,
        value_ids: [],
        quantity: nextQty,
        price: toDecimalStr(linePrice, 2),
        discount: "0.00",
        tax: toDecimalStr(lineTax, 2),
        final_price: toDecimalStr(lineFinal, 2),
      });
    }
  }

  await recalcCartTotals(db, cart.id);
  return SuccessResponse(res, await formatCartResponse(db, branchId, unique_key, lang), 200);
}

export async function getPosCart(req: Request, res: Response) {
  const uniqueKey = typeof req.query.unique_key === "string" ? req.query.unique_key.trim() : "";
  if (!uniqueKey) throw new BadRequest("unique_key query parameter is required");
  const lang = extractLang(req) || "en";
  return SuccessResponse(res, await formatCartResponse(req.db, req.cashier!.branchId!, uniqueKey, lang), 200);
}

export async function updatePosCartItem(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req) || "en";
  const branchId = req.cashier!.branchId!;
  const { orderProductId } = req.params;
  const { unique_key, quantity } = req.body as { unique_key: string; quantity: number };

  const [cart] = await db
    .select()
    .from(orderCart)
    .where(eq(orderCart.unique_key, unique_key))
    .limit(1);
  if (!cart) throw new NotFound("Cart not found");

  const [line] = await db
    .select()
    .from(orderProduct)
    .where(and(eq(orderProduct.id, orderProductId), eq(orderProduct.order_cart_id, cart.id)))
    .limit(1);
  if (!line) throw new NotFound("Cart item not found");

  const nextQty = Math.trunc(Number(quantity));
  if (line.product_id) {
    const parsedLineIds = parseJsonIfNeeded(line.value_ids);
    const valIds = Array.isArray(parsedLineIds) ? parsedLineIds.map(String) : [];
    const info = await resolveBranchUnitPricing(db, branchId, line.product_id, valIds);
    if (info.availableQty < nextQty) {
      throw new ConflictError("Insufficient branch stock for requested quantity");
    }
    await db
      .update(orderProduct)
      .set({
        quantity: nextQty,
        price: toDecimalStr(round2(info.unitBase * nextQty), 2),
        discount: toDecimalStr(round2(info.unitDisc * nextQty), 2),
        tax: toDecimalStr(round2(info.unitTax * nextQty), 2),
        final_price: toDecimalStr(round2(info.unitFinal * nextQty), 2),
      })
      .where(eq(orderProduct.id, line.id));
  } else if (line.bundle_id) {
    const [bbp] = await db
      .select()
      .from(bundleBranchPrices)
      .where(
        and(
          eq(bundleBranchPrices.branch_id, branchId),
          eq(bundleBranchPrices.bundle_id, line.bundle_id)
        )
      )
      .limit(1);
    if (bbp && !bbp.active) throw new BadRequest("Bundle is inactive in this branch");

    await assertBundleBranchStock(db, branchId, line.bundle_id, nextQty);
    const [b] = await db.select().from(bundles).where(eq(bundles.id, line.bundle_id)).limit(1);
    const unitPrice = bbp ? toNum(bbp.price, 0) : toNum(b?.price, 0);
    const { posTaxByBundleId } = await resolvePosBranchPricingRules(db, branchId);
    const posBundleTax = posTaxByBundleId.get(line.bundle_id) ?? null;
    let unitTax = 0;
    if (posBundleTax) {
      const val = toNum(posBundleTax.amount, 0);
      unitTax = posBundleTax.type === "percentage" ? round2((unitPrice * val) / 100) : round2(val);
    } else if (b?.tax_id) {
      const [tRow] = await db.select().from(taxes).where(eq(taxes.id, b.tax_id)).limit(1);
      if (tRow) {
        const val = toNum(tRow.amount, 0);
        unitTax = tRow.type === "percentage" ? round2((unitPrice * val) / 100) : round2(val);
      }
    }
    await db
      .update(orderProduct)
      .set({
        quantity: nextQty,
        price: toDecimalStr(round2(unitPrice * nextQty), 2),
        tax: toDecimalStr(round2(unitTax * nextQty), 2),
        final_price: toDecimalStr(round2((unitPrice + unitTax) * nextQty), 2),
      })
      .where(eq(orderProduct.id, line.id));
  }

  await recalcCartTotals(db, cart.id);
  return SuccessResponse(res, await formatCartResponse(db, branchId, unique_key, lang), 200);
}

export async function deletePosCartItem(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req) || "en";
  const branchId = req.cashier!.branchId!;
  const uniqueKey = typeof req.query.unique_key === "string" ? req.query.unique_key.trim() : "";
  if (!uniqueKey) throw new BadRequest("unique_key query parameter is required");

  const [cart] = await db
    .select()
    .from(orderCart)
    .where(eq(orderCart.unique_key, uniqueKey))
    .limit(1);
  if (!cart) throw new NotFound("Cart not found");

  await db
    .delete(orderProduct)
    .where(
      and(eq(orderProduct.id, req.params.orderProductId), eq(orderProduct.order_cart_id, cart.id))
    );

  await recalcCartTotals(db, cart.id);
  return SuccessResponse(res, await formatCartResponse(db, branchId, uniqueKey, lang), 200);
}

export async function setPosCartCustomer(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req) || "en";
  const branchId = req.cashier!.branchId!;
  const { unique_key, customer_id } = req.body as {
    unique_key: string;
    customer_id: string | null;
  };

  const [cart] = await db
    .select()
    .from(orderCart)
    .where(eq(orderCart.unique_key, unique_key))
    .limit(1);
  if (!cart) throw new NotFound("Cart not found");

  if (customer_id) {
    const [c] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.id, customer_id))
      .limit(1);
    if (!c) throw new NotFound("Customer not found");
  }

  await db
    .update(orderCart)
    .set({ customer_id: customer_id ?? null })
    .where(eq(orderCart.id, cart.id));

  return SuccessResponse(res, await formatCartResponse(db, branchId, unique_key, lang), 200);
}
