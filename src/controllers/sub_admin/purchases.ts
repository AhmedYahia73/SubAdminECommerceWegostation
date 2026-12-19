import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, like, lte, or, sql } from "drizzle-orm";
import { products, purchaseLines, purchases, suppliers } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { deleteImage, updateImage, uploadImage } from "../../services/imageService";
import {
  extractLocalizedName,
  getListPagination,
  parseDateRange,
} from "../../services/pos/helpers";
import {
  createPurchaseRecord,
  formatPurchase,
  reversePurchaseRecord,
} from "../../services/pos/purchaseService";
import { resolveVariantsByProductIds } from "../../services/pos/variantService";

export async function listPurchases(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const { start, end } = parseDateRange(req.query.dateFrom, req.query.dateTo);
  const conditions = [];

  if (req.query.warehouseId) conditions.push(eq(purchases.warehouse_id, String(req.query.warehouseId)));
  if (req.query.branchId) conditions.push(eq(purchases.branch_id, String(req.query.branchId)));
  if (req.query.supplierId) conditions.push(eq(purchases.supplier_id, String(req.query.supplierId)));
  if (req.query.paymentType) conditions.push(eq(purchases.payment_type, String(req.query.paymentType) as any));
  if (start) conditions.push(gte(purchases.createdAt, start));
  if (end) conditions.push(lte(purchases.createdAt, end));

  if (search) {
    const pattern = `%${search}%`;
    const [supRows, prodRows] = await Promise.all([
      db.select({ id: suppliers.id }).from(suppliers).where(like(suppliers.name, pattern)),
      db.select({ id: products.id }).from(products).where(like(products.name, pattern)),
    ]);
    const searchOr = [like(purchases.reference, pattern)];
    if (supRows.length > 0) searchOr.push(inArray(purchases.supplier_id, supRows.map((s) => s.id)));
    if (prodRows.length > 0) {
      const lineRows = await db
        .select({ pid: purchaseLines.purchase_id })
        .from(purchaseLines)
        .where(inArray(purchaseLines.product_id, prodRows.map((p) => p.id)));
      if (lineRows.length > 0) {
        searchOr.push(inArray(purchases.id, Array.from(new Set(lineRows.map((l) => l.pid)))));
      }
    }
    conditions.push(or(...searchOr)!);
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(purchases)
    .where(whereClause);
  const rows = await db
    .select()
    .from(purchases)
    .where(whereClause)
    .orderBy(desc(purchases.createdAt))
    .limit(limit)
    .offset(offset);

  const items = await Promise.all(rows.map((r) => formatPurchase(db, r)));
  return SuccessResponse(res, { items, page, limit, total: Number(countRow?.total || 0) }, 200);
}

export async function searchPurchaseProducts(req: Request, res: Response) {
  const db = req.db;
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const whereClause = search
    ? or(
        like(products.name, `%${search}%`),
        like(products.code, `%${search}%`),
        like(products.scan_code, `%${search}%`)
      )
    : undefined;

  const prodRows = await db.select().from(products).where(whereClause).limit(20);
  const { byProductId } = await resolveVariantsByProductIds(
    db,
    prodRows.map((p) => p.id)
  );

  const items = prodRows.map((p) => ({
    productId: p.id,
    name: extractLocalizedName(p.name).name,
    code: p.code ?? null,
    hasSerial: Boolean(p.has_serial),
    productValues: (byProductId.get(p.id) ?? []).map((v) => ({
      productValueId: v.productValueId,
      sku: v.sku,
      price: v.price,
      attributes: v.attributes,
    })),
  }));

  return SuccessResponse(res, items, 200);
}

export async function getPurchaseById(req: Request, res: Response) {
  const [row] = await req.db
    .select()
    .from(purchases)
    .where(eq(purchases.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Purchase not found");
  return SuccessResponse(res, await formatPurchase(req.db, row), 200);
}

export async function createPurchase(req: Request, res: Response) {
  const db = req.db;
  let receiptUrl: string | null = null;
  if (req.file || req.body.receiptImage) {
    receiptUrl = (await uploadImage(req, req.file || req.body.receiptImage, "uploads")) || null;
  }

  const { purchaseId } = await createPurchaseRecord(db, {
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

  const [created] = await db.select().from(purchases).where(eq(purchases.id, purchaseId)).limit(1);
  return SuccessResponse(res, await formatPurchase(db, created), 201);
}

export async function updatePurchase(req: Request, res: Response) {
  const db = req.db;
  const old = await reversePurchaseRecord(db, req.params.id);

  let receiptUrl = old.receipt_image ?? null;
  if (req.file) {
    receiptUrl = (await updateImage(req, req.file, "uploads", old.receipt_image)) || null;
  } else if (req.body.receiptImage !== undefined && req.body.receiptImage !== old.receipt_image) {
    if (!req.body.receiptImage) {
      await deleteImage(old.receipt_image);
      receiptUrl = null;
    } else {
      receiptUrl =
        (await updateImage(req, req.body.receiptImage, "uploads", old.receipt_image)) || null;
    }
  }

  const { purchaseId } = await createPurchaseRecord(db, {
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

  const [created] = await db.select().from(purchases).where(eq(purchases.id, purchaseId)).limit(1);
  return SuccessResponse(res, await formatPurchase(db, created), 200);
}

export async function deletePurchase(req: Request, res: Response) {
  const db = req.db;
  const old = await reversePurchaseRecord(db, req.params.id);
  if (old.receipt_image) await deleteImage(old.receipt_image);
  return SuccessResponse(res, { deleted: true }, 200);
}
