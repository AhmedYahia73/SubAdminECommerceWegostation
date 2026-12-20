"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listPurchases = listPurchases;
exports.searchPurchaseProducts = searchPurchaseProducts;
exports.getPurchaseById = getPurchaseById;
exports.createPurchase = createPurchase;
exports.updatePurchase = updatePurchase;
exports.deletePurchase = deletePurchase;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const imageService_1 = require("../../services/imageService");
const helpers_1 = require("../../services/pos/helpers");
const purchaseService_1 = require("../../services/pos/purchaseService");
const variantService_1 = require("../../services/pos/variantService");
async function listPurchases(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.dateFrom, req.query.dateTo);
    const conditions = [];
    if (req.query.warehouseId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.purchases.warehouse_id, String(req.query.warehouseId)));
    if (req.query.branchId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.purchases.branch_id, String(req.query.branchId)));
    if (req.query.supplierId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.purchases.supplier_id, String(req.query.supplierId)));
    if (req.query.paymentType)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.purchases.payment_type, String(req.query.paymentType)));
    if (start)
        conditions.push((0, drizzle_orm_1.gte)(schema_1.purchases.createdAt, start));
    if (end)
        conditions.push((0, drizzle_orm_1.lte)(schema_1.purchases.createdAt, end));
    if (search) {
        const pattern = `%${search}%`;
        const [supRows, prodRows] = await Promise.all([
            db.select({ id: schema_1.suppliers.id }).from(schema_1.suppliers).where((0, drizzle_orm_1.like)(schema_1.suppliers.name, pattern)),
            db.select({ id: schema_1.products.id }).from(schema_1.products).where((0, drizzle_orm_1.like)(schema_1.products.name, pattern)),
        ]);
        const searchOr = [(0, drizzle_orm_1.like)(schema_1.purchases.reference, pattern)];
        if (supRows.length > 0)
            searchOr.push((0, drizzle_orm_1.inArray)(schema_1.purchases.supplier_id, supRows.map((s) => s.id)));
        if (prodRows.length > 0) {
            const lineRows = await db
                .select({ pid: schema_1.purchaseLines.purchase_id })
                .from(schema_1.purchaseLines)
                .where((0, drizzle_orm_1.inArray)(schema_1.purchaseLines.product_id, prodRows.map((p) => p.id)));
            if (lineRows.length > 0) {
                searchOr.push((0, drizzle_orm_1.inArray)(schema_1.purchases.id, Array.from(new Set(lineRows.map((l) => l.pid)))));
            }
        }
        conditions.push((0, drizzle_orm_1.or)(...searchOr));
    }
    const whereClause = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.purchases)
        .where(whereClause);
    const rows = await db
        .select()
        .from(schema_1.purchases)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.purchases.createdAt))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map((r) => (0, purchaseService_1.formatPurchase)(db, r)));
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total: Number(countRow?.total || 0) }, 200);
}
async function searchPurchaseProducts(req, res) {
    const db = req.db;
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const whereClause = search
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.products.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.products.code, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.products.scan_code, `%${search}%`))
        : undefined;
    const prodRows = await db.select().from(schema_1.products).where(whereClause).limit(20);
    const { byProductId } = await (0, variantService_1.resolveVariantsByProductIds)(db, prodRows.map((p) => p.id));
    const items = prodRows.map((p) => ({
        productId: p.id,
        name: (0, helpers_1.extractLocalizedName)(p.name).name,
        code: p.code ?? null,
        hasSerial: Boolean(p.has_serial),
        productValues: (byProductId.get(p.id) ?? []).map((v) => ({
            productValueId: v.productValueId,
            sku: v.sku,
            price: v.price,
            attributes: v.attributes,
        })),
    }));
    return (0, response_1.SuccessResponse)(res, items, 200);
}
async function getPurchaseById(req, res) {
    const [row] = await req.db
        .select()
        .from(schema_1.purchases)
        .where((0, drizzle_orm_1.eq)(schema_1.purchases.id, req.params.id))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Purchase not found");
    return (0, response_1.SuccessResponse)(res, await (0, purchaseService_1.formatPurchase)(req.db, row), 200);
}
async function createPurchase(req, res) {
    const db = req.db;
    let uploadedReceiptUrl = null;
    let receiptUrl = null;
    if (req.file) {
        uploadedReceiptUrl = (await (0, imageService_1.uploadImage)(req, req.file, "uploads")) || null;
        receiptUrl = uploadedReceiptUrl;
    }
    else if (req.body.receiptImage) {
        receiptUrl = (await (0, imageService_1.uploadImage)(req, req.body.receiptImage, "uploads")) || null;
    }
    let created;
    try {
        created = await db.transaction(async (rawTx) => {
            const tx = rawTx;
            const { purchaseId } = await (0, purchaseService_1.createPurchaseRecord)(tx, {
                warehouseId: req.body.warehouseId ?? null,
                branchId: req.body.branchId ?? null,
                supplierId: req.body.supplierId,
                paymentType: req.body.paymentType,
                generalTaxRate: req.body.generalTaxRate ?? null,
                generalDiscount: req.body.generalDiscount ?? 0,
                shippingCost: req.body.shippingCost ?? 0,
                payments: req.body.payments ?? [],
                lines: req.body.lines,
                receiptImage: receiptUrl,
                note: req.body.note ?? null,
                source: "dashboard",
            });
            const [row] = await tx.select().from(schema_1.purchases).where((0, drizzle_orm_1.eq)(schema_1.purchases.id, purchaseId)).limit(1);
            return row;
        });
    }
    catch (err) {
        if (uploadedReceiptUrl)
            await (0, imageService_1.deleteImage)(uploadedReceiptUrl).catch(() => { });
        throw err;
    }
    return (0, response_1.SuccessResponse)(res, await (0, purchaseService_1.formatPurchase)(db, created), 201);
}
async function updatePurchase(req, res) {
    const db = req.db;
    const [existing] = await db
        .select({
        id: schema_1.purchases.id,
        reference: schema_1.purchases.reference,
        receipt_image: schema_1.purchases.receipt_image,
    })
        .from(schema_1.purchases)
        .where((0, drizzle_orm_1.eq)(schema_1.purchases.id, req.params.id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Purchase not found");
    let newlyUploadedUrl = null;
    let nextReceiptUrl = existing.receipt_image ?? null;
    let shouldDeleteOldReceipt = false;
    if (req.file) {
        newlyUploadedUrl = (await (0, imageService_1.uploadImage)(req, req.file, "uploads")) || null;
        nextReceiptUrl = newlyUploadedUrl;
        shouldDeleteOldReceipt = Boolean(existing.receipt_image);
    }
    else if (req.body.receiptImage !== undefined && req.body.receiptImage !== existing.receipt_image) {
        if (!req.body.receiptImage) {
            nextReceiptUrl = null;
            shouldDeleteOldReceipt = Boolean(existing.receipt_image);
        }
        else {
            nextReceiptUrl = (await (0, imageService_1.uploadImage)(req, req.body.receiptImage, "uploads")) || null;
            shouldDeleteOldReceipt = Boolean(existing.receipt_image);
        }
    }
    let created;
    try {
        created = await db.transaction(async (rawTx) => {
            const tx = rawTx;
            const old = await (0, purchaseService_1.reversePurchaseRecord)(tx, req.params.id);
            const { purchaseId } = await (0, purchaseService_1.createPurchaseRecord)(tx, {
                fixedId: old.id,
                fixedReference: old.reference,
                warehouseId: req.body.warehouseId ?? null,
                branchId: req.body.branchId ?? null,
                supplierId: req.body.supplierId,
                paymentType: req.body.paymentType,
                generalTaxRate: req.body.generalTaxRate ?? null,
                generalDiscount: req.body.generalDiscount ?? 0,
                shippingCost: req.body.shippingCost ?? 0,
                payments: req.body.payments ?? [],
                lines: req.body.lines,
                receiptImage: nextReceiptUrl,
                note: req.body.note ?? null,
                source: "dashboard",
            });
            const [row] = await tx.select().from(schema_1.purchases).where((0, drizzle_orm_1.eq)(schema_1.purchases.id, purchaseId)).limit(1);
            return row;
        });
    }
    catch (err) {
        if (newlyUploadedUrl)
            await (0, imageService_1.deleteImage)(newlyUploadedUrl).catch(() => { });
        throw err;
    }
    if (shouldDeleteOldReceipt && existing.receipt_image) {
        await (0, imageService_1.deleteImage)(existing.receipt_image).catch(() => { });
    }
    return (0, response_1.SuccessResponse)(res, await (0, purchaseService_1.formatPurchase)(db, created), 200);
}
async function deletePurchase(req, res) {
    const db = req.db;
    const old = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        return (0, purchaseService_1.reversePurchaseRecord)(tx, req.params.id);
    });
    if (old.receipt_image)
        await (0, imageService_1.deleteImage)(old.receipt_image);
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
