import { Request, Response } from "express";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import {
  attributes,
  brands,
  bundleBranchPrices,
  bundleItems,
  bundles,
  categories,
  discounts,
  productBranchPrices,
  productBranchPriceValues,
  productPriceTiers,
  products,
  productSerials,
  productStock,
  productValues,
  taxes,
  values,
  warranties,
} from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { getListPagination, round2, toNum } from "../../services/pos/helpers";
import { resolvePosBranchPricingRules } from "../../services/pos/posPricingService";

function computeTaxAndDiscount(
  basePrice: number,
  discountRow: { type: string; amount: string | number } | null | undefined,
  taxRow: { type: string; amount: string | number } | null | undefined
) {
  let discountAmt = 0;
  if (discountRow) {
    const val = toNum(discountRow.amount, 0);
    discountAmt =
      discountRow.type === "percentage" ? round2((basePrice * val) / 100) : round2(val);
    if (discountAmt > basePrice) discountAmt = basePrice;
  }
  const afterDisc = Math.max(0, round2(basePrice - discountAmt));
  let taxAmt = 0;
  if (taxRow) {
    const val = toNum(taxRow.amount, 0);
    taxAmt = taxRow.type === "percentage" ? round2((afterDisc * val) / 100) : round2(val);
  }
  const finalPrice = round2(afterDisc + taxAmt);
  return { price: round2(basePrice), discount: discountAmt, tax: taxAmt, final_price: finalPrice };
}

export async function getPosCategories(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req) || "en";
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";

  const rows = await db
    .select()
    .from(categories)
    .orderBy(categories.order_number);

  const items = rows
    .map((c) => ({
      id: c.id,
      name: getLocalizedText(c.name, lang),
      category_id: c.category_id ?? null,
      order_number: c.order_number,
      banner: c.banner ?? null,
      cover_image: c.cover_image ?? null,
    }))
    .filter((c) => (!search ? true : c.name.toLowerCase().includes(search)));

  return SuccessResponse(res, items, 200);
}

export async function getPosBrands(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req) || "en";
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";

  const rows = await db.select().from(brands);
  const items = rows
    .map((b) => ({
      id: b.id,
      name: getLocalizedText(b.name, lang),
      logo: b.logo ?? null,
    }))
    .filter((b) => (!search ? true : b.name.toLowerCase().includes(search)));

  return SuccessResponse(res, items, 200);
}

export async function getPosBundles(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req) || "en";
  const branchId = req.cashier!.branchId!;
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";

  const allBundles = await db.select().from(bundles).where(eq(bundles.status, true));
  if (allBundles.length === 0) return SuccessResponse(res, [], 200);

  const bundleIds = allBundles.map((b) => b.id);
  const allItems = await db
    .select()
    .from(bundleItems)
    .where(inArray(bundleItems.bundle_id, bundleIds));

  const prodIds = Array.from(new Set(allItems.map((i) => i.product_id)));
  const [prodRows, stockRows, bbpRows] = await Promise.all([
    prodIds.length > 0
      ? db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, prodIds))
      : Promise.resolve([]),
    prodIds.length > 0
      ? db
          .select()
          .from(productStock)
          .where(and(eq(productStock.branch_id, branchId), inArray(productStock.product_id, prodIds)))
      : Promise.resolve([]),
    db
      .select()
      .from(bundleBranchPrices)
      .where(and(eq(bundleBranchPrices.branch_id, branchId), inArray(bundleBranchPrices.bundle_id, bundleIds))),
  ]);

  const bbpByBundle = new Map(bbpRows.map((r) => [r.bundle_id, r]));

  const prodMap = new Map(prodRows.map((p) => [p.id, getLocalizedText(p.name, lang)]));
  const branchStockByProduct = new Map<string, number>();
  for (const s of stockRows) {
    branchStockByProduct.set(
      s.product_id,
      (branchStockByProduct.get(s.product_id) ?? 0) + toNum(s.quantity, 0)
    );
  }

  const itemsByBundle = new Map<string, typeof allItems>();
  for (const it of allItems) {
    const arr = itemsByBundle.get(it.bundle_id) ?? [];
    arr.push(it);
    itemsByBundle.set(it.bundle_id, arr);
  }

  const [allTaxRows, { posTaxByBundleId }] = await Promise.all([
    db.select().from(taxes),
    resolvePosBranchPricingRules(db, branchId),
  ]);
  const bundleTaxMap = new Map(allTaxRows.map((t) => [t.id, t]));

  const result = allBundles
    .filter((b) => {
      const bbp = bbpByBundle.get(b.id);
      if (bbp && !bbp.active) return false;
      return true;
    })
    .map((b) => {
      const bbp = bbpByBundle.get(b.id);
      const name = getLocalizedText(b.name, lang);
      const description = b.description ? getLocalizedText(b.description, lang) : "";
      const bItems = itemsByBundle.get(b.id) ?? [];
      const minStock =
        bItems.length === 0
          ? 0
          : Math.min(
              ...bItems.map((it) => Math.floor(branchStockByProduct.get(it.product_id) ?? 0))
            );
      const bundleStock = Math.max(0, minStock);
      const price = bbp ? toNum(bbp.price, 0) : toNum(b.price, 0);
      const taxRow = posTaxByBundleId.get(b.id) ?? (b.tax_id ? bundleTaxMap.get(b.tax_id) : null);
      const pricing = computeTaxAndDiscount(price, null, taxRow);
      return {
        id: b.id,
        name,
        description,
        image: b.image ?? null,
        stock: bundleStock,
        outOfStock: bundleStock <= 0,
        price: pricing.price,
        tax_val: pricing.tax,
        final_price: pricing.final_price,
        bundle_items: bItems.map((it) => ({
          product: { id: it.product_id, name: prodMap.get(it.product_id) ?? "" },
          attributes: [],
        })),
      };
    })
    .filter((b) => {
      if (!search) return true;
      return (
        b.name.toLowerCase().includes(search) ||
        (b.description && b.description.toLowerCase().includes(search))
      );
    });

  return SuccessResponse(res, result, 200);
}

async function formatPosProducts(
  db: Request["db"],
  branchId: string,
  lang: string,
  prodRows: Array<typeof products.$inferSelect>
) {
  if (prodRows.length === 0) return [];
  const prodIds = prodRows.map((p) => p.id);

  const [
    branchPriceRows,
    stockRows,
    pvRows,
    tierRows,
    discRows,
    taxRows,
    warrantyRows,
    posRules,
  ] = await Promise.all([
    db
      .select()
      .from(productBranchPrices)
      .where(and(eq(productBranchPrices.branch_id, branchId), inArray(productBranchPrices.product_id, prodIds))),
    db
      .select()
      .from(productStock)
      .where(and(eq(productStock.branch_id, branchId), inArray(productStock.product_id, prodIds))),
    db.select().from(productValues).where(inArray(productValues.product_id, prodIds)),
    db.select().from(productPriceTiers).where(inArray(productPriceTiers.product_id, prodIds)),
    db.select().from(discounts),
    db.select().from(taxes),
    db.select().from(warranties),
    resolvePosBranchPricingRules(db, branchId),
  ]);

  const bpIds = branchPriceRows.map((bp) => bp.id);
  const bpValRows =
    bpIds.length > 0
      ? await db
          .select()
          .from(productBranchPriceValues)
          .where(inArray(productBranchPriceValues.product_branch_price_id, bpIds))
      : [];

  const allValIds = Array.from(
    new Set(
      pvRows.flatMap((pv) => {
        const parsed = parseJsonIfNeeded(pv.value_ids);
        return Array.isArray(parsed) ? parsed.map(String) : [];
      })
    )
  );
  const valRows =
    allValIds.length > 0
      ? await db.select().from(values).where(inArray(values.id, allValIds))
      : [];
  const attrIds = Array.from(new Set(valRows.map((v) => v.attribute_id)));
  const attrRows =
    attrIds.length > 0
      ? await db.select().from(attributes).where(inArray(attributes.id, attrIds))
      : [];

  const bpByProd = new Map(branchPriceRows.map((bp) => [bp.product_id, bp]));
  const bpValByBpAndPv = new Map(
    bpValRows.map((v) => [`${v.product_branch_price_id}|${v.product_value_id}`, toNum(v.price, 0)])
  );
  const stockByKey = new Map(
    stockRows.map((s) => [`${s.product_id}|${s.product_value_id ?? ""}`, toNum(s.quantity, 0)])
  );
  const discMap = new Map(discRows.map((d) => [d.id, d]));
  const taxMap = new Map(taxRows.map((t) => [t.id, t]));
  const warMap = new Map(warrantyRows.map((w) => [w.id, w]));
  const valMap = new Map(valRows.map((v) => [v.id, v]));
  const attrMap = new Map(attrRows.map((a) => [a.id, a]));

  const pvByProd = new Map<string, typeof pvRows>();
  for (const pv of pvRows) {
    const arr = pvByProd.get(pv.product_id) ?? [];
    arr.push(pv);
    pvByProd.set(pv.product_id, arr);
  }
  const tierByProd = new Map<string, typeof tierRows>();
  for (const t of tierRows) {
    const arr = tierByProd.get(t.product_id) ?? [];
    arr.push(t);
    tierByProd.set(t.product_id, arr);
  }

  return prodRows
    .filter((p) => {
      const bp = bpByProd.get(p.id);
      if (bp && !bp.active) return false;
      return true;
    })
    .map((p) => {
      const bp = bpByProd.get(p.id);
      const disc =
        posRules.posDiscountByProductId.get(p.id) ?? (p.discount_id ? discMap.get(p.discount_id) : null);
      const tax =
        posRules.posTaxByProductId.get(p.id) ?? (p.tax_id ? taxMap.get(p.tax_id) : null);
      const war = p.warrantly_id ? warMap.get(p.warrantly_id) : null;

      const basePrice = bp ? toNum(bp.price, 0) : toNum(p.price, 0);
      const pricing = computeTaxAndDiscount(basePrice, disc, tax);

      const pvs = pvByProd.get(p.id) ?? [];
      const attrGroupMap = new Map<
        string,
        { id: string; name: string; values: Array<{ id: string; name: string; value: string | null }> }
      >();

      const formattedVariants = pvs.map((pv) => {
        const parsedIds = parseJsonIfNeeded(pv.value_ids);
        const ids: string[] = Array.isArray(parsedIds) ? parsedIds.map(String) : [];
        const resolvedVals = ids.map((vid) => {
          const v = valMap.get(vid);
          const vName = v ? getLocalizedText(v.name, lang) : "";
          if (v) {
            const a = attrMap.get(v.attribute_id);
            if (a) {
              const existing = attrGroupMap.get(a.id) ?? {
                id: a.id,
                name: getLocalizedText(a.name, lang),
                values: [],
              };
              if (!existing.values.some((x) => x.id === v.id)) {
                existing.values.push({ id: v.id, name: vName, value: v.value ?? null });
              }
              attrGroupMap.set(a.id, existing);
            }
          }
          return { id: vid, name: vName };
        });

        const overridePvPrice = bp
          ? bpValByBpAndPv.get(`${bp.id}|${pv.id}`) ?? toNum(bp.price, 0)
          : toNum(pv.price, 0);
        const vPricing = computeTaxAndDiscount(overridePvPrice, disc, tax);
        const branchQty = stockByKey.get(`${p.id}|${pv.id}`) ?? 0;

        return {
          id: pv.id,
          sku: pv.sku ?? null,
          scanCode: pv.scan_code ?? null,
          value_ids: resolvedVals,
          quantity: branchQty,
          outOfStock: branchQty <= 0,
          image: pv.image ?? p.image,
          price: vPricing.price,
          tax: vPricing.tax,
          discount: vPricing.discount,
          final_price: vPricing.final_price,
          price_tiers: [],
        };
      });

      const tiers = (tierByProd.get(p.id) ?? []).map((t) => {
        const tPricing = computeTaxAndDiscount(toNum(t.price, 0), disc, tax);
        return {
          id: t.id,
          quantity: t.quantity,
          price: tPricing.price,
          tax: tPricing.tax,
          discount: tPricing.discount,
          final_price: tPricing.final_price,
        };
      });

      const simpleStock =
        pvs.length > 0
          ? formattedVariants.reduce((sum, v) => sum + v.quantity, 0)
          : (stockByKey.get(`${p.id}|`) ?? 0);

      return {
        id: p.id,
        name: getLocalizedText(p.name, lang),
        code: p.code ?? null,
        scanCode: p.scan_code ?? null,
        hasSerial: Boolean(p.has_serial),
        stock: simpleStock,
        outOfStock: simpleStock <= 0,
        image: p.image,
        has_size_chart: Boolean(p.size_chart_id),
        size_chart_id: p.size_chart_id ?? null,
        custom_label: null,
        gallery: Array.isArray(p.gallery) ? p.gallery : [],
        rate: 0,
        can_review: false,
        warrantly_note: p.warrantly_note ?? null,
        warranty: war
          ? {
              id: war.id,
              text: getLocalizedText(war.text, lang),
              period: getLocalizedText(war.period, lang),
              logo: war.logo ?? null,
            }
          : null,
        price: pricing.price,
        tax: pricing.tax,
        discount: pricing.discount,
        final_price: pricing.final_price,
        price_tiers: tiers,
        variants: formattedVariants,
        attributes: Array.from(attrGroupMap.values()),
      };
    });
}

export async function getPosFeaturedProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req) || "en";
  const branchId = req.cashier!.branchId!;
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";

  const rows = await db
    .select()
    .from(products)
    .where(
      and(
        eq(products.published, true),
        eq(products.is_featured, true),
        inArray(products.visibility, ["pos", "all"])
      )
    )
    .orderBy(desc(products.createdAt));

  const formatted = await formatPosProducts(db, branchId, lang, rows);
  const filtered = search
    ? formatted.filter((p) => p.name.toLowerCase().includes(search))
    : formatted;

  return SuccessResponse(res, filtered, 200);
}

export async function getPosProducts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req) || "en";
  const branchId = req.cashier!.branchId!;
  const { page, limit, offset, search } = getListPagination(req);
  const categoryId = typeof req.query.category_id === "string" ? req.query.category_id.trim() : "";
  const brandId = typeof req.query.brand_id === "string" ? req.query.brand_id.trim() : "";

  const conds = [
    eq(products.published, true),
    inArray(products.visibility, ["pos", "all"]),
  ];
  if (categoryId) conds.push(eq(products.category_id, categoryId));
  if (brandId) conds.push(eq(products.brand_id, brandId));

  const rows = await db
    .select()
    .from(products)
    .where(and(...conds))
    .orderBy(desc(products.createdAt));

  const searchLower = search.toLowerCase();
  const rowIds = rows.map((r) => r.id);
  const matchedVariantByProduct = new Map<string, string>();

  let matched = rows;
  if (searchLower && rowIds.length > 0) {
    const pvMatches = await db
      .select({
        id: productValues.id,
        product_id: productValues.product_id,
        sku: productValues.sku,
        scan_code: productValues.scan_code,
      })
      .from(productValues)
      .where(inArray(productValues.product_id, rowIds));

    for (const pv of pvMatches) {
      const sku = (pv.sku || "").toLowerCase();
      const vScan = (pv.scan_code || "").toLowerCase();
      if ((sku && sku === searchLower) || (vScan && vScan === searchLower)) {
        matchedVariantByProduct.set(pv.product_id, pv.id);
      } else if (
        !matchedVariantByProduct.has(pv.product_id) &&
        ((sku && sku.includes(searchLower)) || (vScan && vScan.includes(searchLower)))
      ) {
        matchedVariantByProduct.set(pv.product_id, pv.id);
      }
    }

    matched = rows.filter((p) => {
      if (matchedVariantByProduct.has(p.id)) return true;
      const nameObj = parseJsonIfNeeded(p.name) as Record<string, string> | null;
      const descObj = p.description
        ? (parseJsonIfNeeded(p.description) as Record<string, string> | null)
        : null;
      const nameMatch = nameObj
        ? Object.values(nameObj).some((v) => String(v).toLowerCase().includes(searchLower))
        : getLocalizedText(p.name, lang).toLowerCase().includes(searchLower);
      const descMatch = descObj
        ? Object.values(descObj).some((v) => String(v).toLowerCase().includes(searchLower))
        : false;
      const code = (p.code || "").toLowerCase();
      const scan = (p.scan_code || "").toLowerCase();
      return (
        nameMatch ||
        descMatch ||
        code.includes(searchLower) ||
        scan.includes(searchLower)
      );
    });
  }

  const formattedAll = (await formatPosProducts(db, branchId, lang, matched)).map((item) => ({
    ...item,
    matchedVariantId: searchLower ? (matchedVariantByProduct.get(item.id) ?? null) : null,
  }));
  const total = formattedAll.length;
  const items = formattedAll.slice(offset, offset + limit);

  return SuccessResponse(res, { items, page, limit, total }, 200);
}

export async function getPosProductById(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req) || "en";
  const branchId = req.cashier!.branchId!;

  const [row] = await db
    .select()
    .from(products)
    .where(
      and(
        eq(products.id, req.params.id),
        inArray(products.visibility, ["pos", "all"])
      )
    )
    .limit(1);
  if (!row) throw new NotFound("Product not found");

  const formatted = await formatPosProducts(db, branchId, lang, [row]);
  if (formatted.length === 0) throw new NotFound("Product is inactive in this branch");

  let availableSerials: string[] = [];
  if (Boolean(row.has_serial)) {
    const serRows = await db
      .select({ serial: productSerials.serial })
      .from(productSerials)
      .where(
        and(
          eq(productSerials.product_id, row.id),
          eq(productSerials.branch_id, branchId),
          eq(productSerials.status, "in_stock")
        )
      );
    availableSerials = serRows.map((s) => s.serial);
  }

  return SuccessResponse(res, { ...formatted[0], availableSerials }, 200);
}
