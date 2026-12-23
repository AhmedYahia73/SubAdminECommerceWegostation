"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPosCategories = getPosCategories;
exports.getPosBrands = getPosBrands;
exports.getPosBundles = getPosBundles;
exports.getPosFeaturedProducts = getPosFeaturedProducts;
exports.getPosProducts = getPosProducts;
exports.getPosProductById = getPosProductById;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const helpers_1 = require("../../services/pos/helpers");
function computeTaxAndDiscount(basePrice, discountRow, taxRow) {
    let discountAmt = 0;
    if (discountRow) {
        const val = (0, helpers_1.toNum)(discountRow.value, 0);
        discountAmt =
            discountRow.type === "percentage" ? (0, helpers_1.round2)((basePrice * val) / 100) : (0, helpers_1.round2)(val);
        if (discountAmt > basePrice)
            discountAmt = basePrice;
    }
    const afterDisc = Math.max(0, (0, helpers_1.round2)(basePrice - discountAmt));
    let taxAmt = 0;
    if (taxRow) {
        const val = (0, helpers_1.toNum)(taxRow.value, 0);
        taxAmt = taxRow.type === "percentage" ? (0, helpers_1.round2)((afterDisc * val) / 100) : (0, helpers_1.round2)(val);
    }
    const finalPrice = (0, helpers_1.round2)(afterDisc + taxAmt);
    return { price: (0, helpers_1.round2)(basePrice), discount: discountAmt, tax: taxAmt, final_price: finalPrice };
}
async function getPosCategories(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const rows = await db
        .select()
        .from(schema_1.categories)
        .where((0, drizzle_orm_1.eq)(schema_1.categories.status, true))
        .orderBy(schema_1.categories.order_number);
    const items = rows
        .map((c) => ({
        id: c.id,
        name: (0, localization_1.getLocalizedText)(c.name, lang),
        category_id: c.category_id ?? null,
        order_number: c.order_number,
        banner: c.banner ?? null,
        cover_image: c.cover_image ?? null,
    }))
        .filter((c) => (!search ? true : c.name.toLowerCase().includes(search)));
    return (0, response_1.SuccessResponse)(res, items, 200);
}
async function getPosBrands(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const rows = await db.select().from(schema_1.brands).where((0, drizzle_orm_1.eq)(schema_1.brands.status, true));
    const items = rows
        .map((b) => ({
        id: b.id,
        name: (0, localization_1.getLocalizedText)(b.name, lang),
        logo: b.logo ?? null,
    }))
        .filter((b) => (!search ? true : b.name.toLowerCase().includes(search)));
    return (0, response_1.SuccessResponse)(res, items, 200);
}
async function getPosBundles(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const branchId = req.cashier.branchId;
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const allBundles = await db.select().from(schema_1.bundles).where((0, drizzle_orm_1.eq)(schema_1.bundles.status, true));
    if (allBundles.length === 0)
        return (0, response_1.SuccessResponse)(res, [], 200);
    const bundleIds = allBundles.map((b) => b.id);
    const allItems = await db
        .select()
        .from(schema_1.bundleItems)
        .where((0, drizzle_orm_1.inArray)(schema_1.bundleItems.bundle_id, bundleIds));
    const prodIds = Array.from(new Set(allItems.map((i) => i.product_id)));
    const [prodRows, stockRows] = await Promise.all([
        prodIds.length > 0
            ? db.select({ id: schema_1.products.id, name: schema_1.products.name }).from(schema_1.products).where((0, drizzle_orm_1.inArray)(schema_1.products.id, prodIds))
            : Promise.resolve([]),
        prodIds.length > 0
            ? db
                .select()
                .from(schema_1.productStock)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productStock.branch_id, branchId), (0, drizzle_orm_1.inArray)(schema_1.productStock.product_id, prodIds)))
            : Promise.resolve([]),
    ]);
    const prodMap = new Map(prodRows.map((p) => [p.id, (0, localization_1.getLocalizedText)(p.name, lang)]));
    const branchStockByProduct = new Map();
    for (const s of stockRows) {
        branchStockByProduct.set(s.product_id, (branchStockByProduct.get(s.product_id) ?? 0) + (0, helpers_1.toNum)(s.quantity, 0));
    }
    const itemsByBundle = new Map();
    for (const it of allItems) {
        const arr = itemsByBundle.get(it.bundle_id) ?? [];
        arr.push(it);
        itemsByBundle.set(it.bundle_id, arr);
    }
    const result = allBundles
        .filter((b) => {
        const bItems = itemsByBundle.get(b.id) ?? [];
        if (bItems.length === 0)
            return false;
        return bItems.every((it) => (branchStockByProduct.get(it.product_id) ?? 0) >= 1);
    })
        .map((b) => {
        const name = (0, localization_1.getLocalizedText)(b.name, lang);
        const description = b.description ? (0, localization_1.getLocalizedText)(b.description, lang) : "";
        const bItems = itemsByBundle.get(b.id) ?? [];
        const price = (0, helpers_1.toNum)(b.price, 0);
        const taxVal = (0, helpers_1.toNum)(b.tax_val, 0);
        return {
            id: b.id,
            name,
            description,
            image: b.image ?? null,
            price,
            tax_val: taxVal,
            final_price: (0, helpers_1.round2)(price + taxVal),
            bundle_items: bItems.map((it) => ({
                product: { id: it.product_id, name: prodMap.get(it.product_id) ?? "" },
                attributes: [],
            })),
        };
    })
        .filter((b) => {
        if (!search)
            return true;
        return (b.name.toLowerCase().includes(search) ||
            (b.description && b.description.toLowerCase().includes(search)));
    });
    return (0, response_1.SuccessResponse)(res, result, 200);
}
async function formatPosProducts(db, branchId, lang, prodRows) {
    if (prodRows.length === 0)
        return [];
    const prodIds = prodRows.map((p) => p.id);
    const [branchPriceRows, stockRows, pvRows, tierRows, discRows, taxRows, warrantyRows,] = await Promise.all([
        db
            .select()
            .from(schema_1.productBranchPrices)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productBranchPrices.branch_id, branchId), (0, drizzle_orm_1.inArray)(schema_1.productBranchPrices.product_id, prodIds))),
        db
            .select()
            .from(schema_1.productStock)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productStock.branch_id, branchId), (0, drizzle_orm_1.inArray)(schema_1.productStock.product_id, prodIds))),
        db.select().from(schema_1.productValues).where((0, drizzle_orm_1.inArray)(schema_1.productValues.product_id, prodIds)),
        db.select().from(schema_1.productPriceTiers).where((0, drizzle_orm_1.inArray)(schema_1.productPriceTiers.product_id, prodIds)),
        db.select().from(schema_1.discounts),
        db.select().from(schema_1.taxes),
        db.select().from(schema_1.warranties),
    ]);
    const bpIds = branchPriceRows.map((bp) => bp.id);
    const bpValRows = bpIds.length > 0
        ? await db
            .select()
            .from(schema_1.productBranchPriceValues)
            .where((0, drizzle_orm_1.inArray)(schema_1.productBranchPriceValues.product_branch_price_id, bpIds))
        : [];
    const allValIds = Array.from(new Set(pvRows.flatMap((pv) => {
        const parsed = (0, localization_1.parseJsonIfNeeded)(pv.value_ids);
        return Array.isArray(parsed) ? parsed.map(String) : [];
    })));
    const valRows = allValIds.length > 0
        ? await db.select().from(schema_1.values).where((0, drizzle_orm_1.inArray)(schema_1.values.id, allValIds))
        : [];
    const attrIds = Array.from(new Set(valRows.map((v) => v.attribute_id)));
    const attrRows = attrIds.length > 0
        ? await db.select().from(schema_1.attributes).where((0, drizzle_orm_1.inArray)(schema_1.attributes.id, attrIds))
        : [];
    const bpByProd = new Map(branchPriceRows.map((bp) => [bp.product_id, bp]));
    const bpValByBpAndPv = new Map(bpValRows.map((v) => [`${v.product_branch_price_id}|${v.product_value_id}`, (0, helpers_1.toNum)(v.price, 0)]));
    const stockByKey = new Map(stockRows.map((s) => [`${s.product_id}|${s.product_value_id ?? ""}`, (0, helpers_1.toNum)(s.quantity, 0)]));
    const discMap = new Map(discRows.map((d) => [d.id, d]));
    const taxMap = new Map(taxRows.map((t) => [t.id, t]));
    const warMap = new Map(warrantyRows.map((w) => [w.id, w]));
    const valMap = new Map(valRows.map((v) => [v.id, v]));
    const attrMap = new Map(attrRows.map((a) => [a.id, a]));
    const pvByProd = new Map();
    for (const pv of pvRows) {
        const arr = pvByProd.get(pv.product_id) ?? [];
        arr.push(pv);
        pvByProd.set(pv.product_id, arr);
    }
    const tierByProd = new Map();
    for (const t of tierRows) {
        const arr = tierByProd.get(t.product_id) ?? [];
        arr.push(t);
        tierByProd.set(t.product_id, arr);
    }
    return prodRows
        .filter((p) => {
        const bp = bpByProd.get(p.id);
        if (bp && !bp.active)
            return false;
        return true;
    })
        .map((p) => {
        const bp = bpByProd.get(p.id);
        const disc = p.discount_id ? discMap.get(p.discount_id) : null;
        const tax = p.tax_id ? taxMap.get(p.tax_id) : null;
        const war = p.warrantly_id ? warMap.get(p.warrantly_id) : null;
        const basePrice = bp ? (0, helpers_1.toNum)(bp.price, 0) : (0, helpers_1.toNum)(p.price, 0);
        const pricing = computeTaxAndDiscount(basePrice, disc, tax);
        const pvs = pvByProd.get(p.id) ?? [];
        const attrGroupMap = new Map();
        const formattedVariants = pvs.map((pv) => {
            const parsedIds = (0, localization_1.parseJsonIfNeeded)(pv.value_ids);
            const ids = Array.isArray(parsedIds) ? parsedIds.map(String) : [];
            const resolvedVals = ids.map((vid) => {
                const v = valMap.get(vid);
                const vName = v ? (0, localization_1.getLocalizedText)(v.name, lang) : "";
                if (v) {
                    const a = attrMap.get(v.attribute_id);
                    if (a) {
                        const existing = attrGroupMap.get(a.id) ?? {
                            id: a.id,
                            name: (0, localization_1.getLocalizedText)(a.name, lang),
                            values: [],
                        };
                        if (!existing.values.some((x) => x.id === v.id)) {
                            existing.values.push({ id: v.id, name: vName, value: v.color ?? null });
                        }
                        attrGroupMap.set(a.id, existing);
                    }
                }
                return { id: vid, name: vName };
            });
            const overridePvPrice = bp
                ? bpValByBpAndPv.get(`${bp.id}|${pv.id}`) ?? (0, helpers_1.toNum)(bp.price, 0)
                : (0, helpers_1.toNum)(pv.price, 0);
            const vPricing = computeTaxAndDiscount(overridePvPrice, disc, tax);
            const branchQty = stockByKey.get(`${p.id}|${pv.id}`) ?? 0;
            return {
                id: pv.id,
                value_ids: resolvedVals,
                quantity: branchQty,
                image: pv.image ?? p.image,
                price: vPricing.price,
                tax: vPricing.tax,
                discount: vPricing.discount,
                final_price: vPricing.final_price,
                price_tiers: [],
            };
        });
        const tiers = (tierByProd.get(p.id) ?? []).map((t) => {
            const tPricing = computeTaxAndDiscount((0, helpers_1.toNum)(t.price, 0), disc, tax);
            return {
                id: t.id,
                quantity: t.quantity,
                price: tPricing.price,
                tax: tPricing.tax,
                discount: tPricing.discount,
                final_price: tPricing.final_price,
            };
        });
        const simpleStock = pvs.length > 0
            ? formattedVariants.reduce((sum, v) => sum + v.quantity, 0)
            : (stockByKey.get(`${p.id}|`) ?? 0);
        return {
            id: p.id,
            name: (0, localization_1.getLocalizedText)(p.name, lang),
            hasSerial: Boolean(p.has_serial),
            stock: simpleStock,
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
                    text: (0, localization_1.getLocalizedText)(war.text, lang),
                    period: (0, localization_1.getLocalizedText)(war.period, lang),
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
async function getPosFeaturedProducts(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const branchId = req.cashier.branchId;
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const rows = await db
        .select()
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.published, true), (0, drizzle_orm_1.eq)(schema_1.products.is_featured, true), (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["pos", "all"])))
        .orderBy((0, drizzle_orm_1.desc)(schema_1.products.createdAt));
    const formatted = await formatPosProducts(db, branchId, lang, rows);
    const filtered = search
        ? formatted.filter((p) => p.name.toLowerCase().includes(search))
        : formatted;
    return (0, response_1.SuccessResponse)(res, filtered, 200);
}
async function getPosProducts(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const branchId = req.cashier.branchId;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const categoryId = typeof req.query.category_id === "string" ? req.query.category_id.trim() : "";
    const brandId = typeof req.query.brand_id === "string" ? req.query.brand_id.trim() : "";
    const conds = [
        (0, drizzle_orm_1.eq)(schema_1.products.published, true),
        (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["pos", "all"]),
    ];
    if (categoryId)
        conds.push((0, drizzle_orm_1.eq)(schema_1.products.category_id, categoryId));
    if (brandId)
        conds.push((0, drizzle_orm_1.eq)(schema_1.products.brand_id, brandId));
    const rows = await db
        .select()
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)(...conds))
        .orderBy((0, drizzle_orm_1.desc)(schema_1.products.createdAt));
    const searchLower = search.toLowerCase();
    const matched = searchLower
        ? rows.filter((p) => {
            const name = (0, localization_1.getLocalizedText)(p.name, lang).toLowerCase();
            const descText = p.description ? (0, localization_1.getLocalizedText)(p.description, lang).toLowerCase() : "";
            const code = (p.code || "").toLowerCase();
            const scan = (p.scan_code || "").toLowerCase();
            return (name.includes(searchLower) ||
                descText.includes(searchLower) ||
                code.includes(searchLower) ||
                scan.includes(searchLower));
        })
        : rows;
    const formattedAll = await formatPosProducts(db, branchId, lang, matched);
    const total = formattedAll.length;
    const items = formattedAll.slice(offset, offset + limit);
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total }, 200);
}
async function getPosProductById(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const branchId = req.cashier.branchId;
    const [row] = await db
        .select()
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, req.params.id), (0, drizzle_orm_1.inArray)(schema_1.products.visibility, ["pos", "all"])))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Product not found");
    const formatted = await formatPosProducts(db, branchId, lang, [row]);
    if (formatted.length === 0)
        throw new Errors_1.NotFound("Product is inactive in this branch");
    return (0, response_1.SuccessResponse)(res, formatted[0], 200);
}
