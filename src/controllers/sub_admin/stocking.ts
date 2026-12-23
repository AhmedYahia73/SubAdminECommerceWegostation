import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import {
  branches,
  products,
  productSerials,
  productStock,
  settings,
  stockingLines,
  stockings,
  suppliers,
  warehouses,
  wastedProducts,
} from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { calculateAverageCost } from "../../services/pos/costService";
import {
  extractLocalizedName,
  extractSingleLocation,
  getListPagination,
  parseDateRange,
  parseJsonArray,
  round2,
  round3,
  toDecimalStr,
  toNum,
} from "../../services/pos/helpers";
import { writeLedgerEntry } from "../../services/pos/ledgerService";
import { writeStockMovement } from "../../services/pos/movementService";
import { createPurchaseRecord } from "../../services/pos/purchaseService";
import {
  addSerialsOnPurchase,
  adjustStockQuantity,
  getStockRow,
  moveSerials,
  setStockQuantity,
  validateSerialsInput,
} from "../../services/pos/stockService";
import { resolveVariantsByProductIds } from "../../services/pos/variantService";

export async function previewStocking(req: Request, res: Response) {
  const db = req.db;
  const { type, branchId, warehouseId, productIds = [] } = req.body;
  const loc = extractSingleLocation(branchId, warehouseId);
  if (!loc) throw new BadRequest("Exactly one of branchId and warehouseId is required");

  let locationObj: any;
  if (loc.type === "branch") {
    const [b] = await db.select().from(branches).where(eq(branches.id, loc.id)).limit(1);
    if (!b) throw new NotFound("Branch not found");
    locationObj = {
      type: "branch",
      id: b.id,
      name: b.name,
      stock: toNum(b.stock, 0),
      showedStock: toNum(b.showed_stock, 0),
      hideStock: toNum(b.hide_stock, 0),
    };
  } else {
    const [w] = await db.select().from(warehouses).where(eq(warehouses.id, loc.id)).limit(1);
    if (!w) throw new NotFound("Warehouse not found");
    locationObj = {
      type: "warehouse",
      id: w.id,
      name: w.name,
      stock: toNum(w.stock, 0),
    };
  }

  let targetProductIds: string[] = [];
  if (type === "full") {
    if (productIds.length > 0) throw new BadRequest("productIds must be empty for full stocking");
    const stockRows = await db
      .select({ pid: productStock.product_id })
      .from(productStock)
      .where(
        loc.branchId
          ? eq(productStock.branch_id, loc.branchId)
          : eq(productStock.warehouse_id, loc.warehouseId!)
      );
    targetProductIds = Array.from(new Set(stockRows.map((s) => s.pid)));
  } else {
    if (productIds.length === 0) {
      throw new BadRequest("productIds is required for partial stocking");
    }
    targetProductIds = Array.from(new Set(productIds));
  }

  if (targetProductIds.length === 0) {
    return SuccessResponse(res, { location: locationObj, lines: [] }, 200);
  }

  const prodRows = await db.select().from(products).where(inArray(products.id, targetProductIds));
  if (type === "partial" && prodRows.length !== targetProductIds.length) {
    throw new BadRequest("One or more productIds do not exist");
  }

  const [{ byProductId }, stockRows, serialRows] = await Promise.all([
    resolveVariantsByProductIds(db, targetProductIds),
    db
      .select()
      .from(productStock)
      .where(
        and(
          inArray(productStock.product_id, targetProductIds),
          loc.branchId
            ? eq(productStock.branch_id, loc.branchId)
            : eq(productStock.warehouse_id, loc.warehouseId!)
        )
      ),
    db
      .select()
      .from(productSerials)
      .where(
        and(
          inArray(productSerials.product_id, targetProductIds),
          eq(productSerials.status, "in_stock"),
          loc.branchId
            ? eq(productSerials.branch_id, loc.branchId)
            : eq(productSerials.warehouse_id, loc.warehouseId!)
        )
      ),
  ]);

  const lines: any[] = [];
  for (const p of prodRows) {
    const variants = byProductId.get(p.id) ?? [];
    const name = extractLocalizedName(p.name).name;
    if (variants.length === 0) {
      const sr = stockRows.find((s) => s.product_id === p.id && !s.product_value_id);
      lines.push({
        productId: p.id,
        productValueId: null,
        name,
        hasSerial: Boolean(p.has_serial),
        attributes: [],
        systemQty: sr ? toNum(sr.quantity, 0) : 0,
        serials: serialRows
          .filter((s) => s.product_id === p.id && !s.product_value_id)
          .map((s) => s.serial),
      });
    } else {
      for (const v of variants) {
        const sr = stockRows.find(
          (s) => s.product_id === p.id && s.product_value_id === v.productValueId
        );
        lines.push({
          productId: p.id,
          productValueId: v.productValueId,
          name,
          hasSerial: Boolean(p.has_serial),
          attributes: v.attributes,
          systemQty: sr ? toNum(sr.quantity, 0) : 0,
          serials: serialRows
            .filter((s) => s.product_id === p.id && s.product_value_id === v.productValueId)
            .map((s) => s.serial),
        });
      }
    }
  }

  return SuccessResponse(res, { location: locationObj, lines }, 200);
}

export async function confirmStocking(req: Request, res: Response) {
  const db = req.db;
  const { type, branchId, warehouseId, showedStock, hideStock, supplierId = null, lines } = req.body;
  const loc = extractSingleLocation(branchId, warehouseId);
  if (!loc) throw new BadRequest("Exactly one of branchId and warehouseId is required");

  const [settingRow] = await db
    .select({ stock_purchase: settings.stock_purchase })
    .from(settings)
    .limit(1);
  const allowDirectEdit = Boolean(settingRow?.stock_purchase);

  if (type === "full" && loc.type === "branch") {
    if (showedStock == null || hideStock == null) {
      throw new BadRequest("showedStock and hideStock are required for full branch stocking");
    }
    const countedTotal = round3(
      lines.reduce((sum: number, l: any) => sum + toNum(l.countedQty, 0), 0)
    );
    if (round3(toNum(showedStock, 0) + toNum(hideStock, 0)) !== countedTotal) {
      throw new BadRequest("showedStock + hideStock must equal sum of countedQty");
    }
  } else if (showedStock != null || hideStock != null) {
    throw new BadRequest("showedStock and hideStock must be omitted for partial or warehouse stocking");
  }

  const lineProdIds: string[] = Array.from(
    new Set<string>(lines.map((l: any) => String(l.productId)))
  );
  const [prodRows, locSerialRows] = await Promise.all([
    db.select({ id: products.id, has_serial: products.has_serial }).from(products).where(inArray(products.id, lineProdIds)),
    db
      .select()
      .from(productSerials)
      .where(
        and(
          inArray(productSerials.product_id, lineProdIds),
          eq(productSerials.status, "in_stock"),
          loc.branchId
            ? eq(productSerials.branch_id, loc.branchId)
            : eq(productSerials.warehouse_id, loc.warehouseId!)
        )
      ),
  ]);
  const prodHasSerialMap = new Map(prodRows.map((p) => [p.id, Boolean(p.has_serial)]));

  const purchaseLinesInput: any[] = [];
  const lineSerialDiffs = new Map<number, { added: string[]; missing: string[] }>();
  let hasPurchase = false;

  for (let idx = 0; idx < lines.length; idx++) {
    const l = lines[idx];
    if (!prodHasSerialMap.has(l.productId)) {
      throw new BadRequest(`Product ${l.productId} not found`);
    }
    const hasSerial = prodHasSerialMap.get(l.productId)!;
    const sr = await getStockRow(db, l.productId, l.productValueId ?? null, loc);
    const currentSys = sr ? toNum(sr.quantity, 0) : 0;
    if (round3(toNum(l.systemQty, 0)) !== round3(currentSys)) {
      throw new ConflictError("Stock changed, preview again");
    }

    const countedQty = round3(toNum(l.countedQty, 0));
    const validatedSerials = validateSerialsInput(hasSerial, countedQty, l.serials);
    const currentSerials = locSerialRows
      .filter(
        (s) =>
          s.product_id === l.productId &&
          (s.product_value_id ?? null) === (l.productValueId ?? null)
      )
      .map((s) => s.serial);
    const currentSet = new Set(currentSerials);
    const countedSet = new Set(validatedSerials);
    const addedSerials = validatedSerials.filter((s) => !currentSet.has(s));
    const missingSerials = currentSerials.filter((s) => !countedSet.has(s));
    lineSerialDiffs.set(idx, { added: addedSerials, missing: missingSerials });

    const diff = round3(countedQty - currentSys);
    if (hasSerial && diff > 0 && addedSerials.length !== diff) {
      throw new BadRequest("Added serials count must match excess quantity");
    }
    if (hasSerial && diff < 0 && missingSerials.length !== Math.abs(diff)) {
      throw new BadRequest("Missing serials count must match shortage quantity");
    }
    if (diff === 0 && l.adjustment !== "none") {
      throw new BadRequest("Adjustment must be 'none' when difference is 0");
    }
    if (diff > 0 && !["purchase", "edit"].includes(l.adjustment)) {
      throw new BadRequest("Excess quantity must use 'purchase' or 'edit'");
    }
    if (diff < 0 && !["waste", "edit"].includes(l.adjustment)) {
      throw new BadRequest("Shortage quantity must use 'waste' or 'edit'");
    }
    if (l.adjustment === "edit") {
      if (!allowDirectEdit) {
        throw new BadRequest(
          "Direct 'edit' adjustment is disabled by settings.stockPurchase; use 'purchase' or 'waste'"
        );
      }
      if (!l.note) throw new BadRequest("note is required for 'edit' adjustment");
    }
    if (l.adjustment === "waste" && !l.note) {
      throw new BadRequest("note is required for 'waste' adjustment");
    }
    if (l.adjustment === "purchase") {
      hasPurchase = true;
      if (!l.note || l.cost == null) {
        throw new BadRequest("note and cost are required for 'purchase' adjustment");
      }
      purchaseLinesInput.push({
        productId: l.productId,
        productValueId: l.productValueId ?? null,
        quantity: diff,
        serials: hasSerial ? addedSerials : [],
        cost: toNum(l.cost, 0),
        discount: 0,
        tax: 0,
      });
    }
  }

  if (hasPurchase) {
    if (!supplierId) throw new BadRequest("supplierId is required when any line uses 'purchase'");
    const [sup] = await db.select().from(suppliers).where(eq(suppliers.id, supplierId)).limit(1);
    if (!sup) throw new BadRequest("Supplier not found");
  } else if (supplierId) {
    throw new BadRequest("supplierId must be null when no line uses 'purchase'");
  }

  const stockingId = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const sid = randomUUID();
    let purchaseId: string | null = null;
    let purchaseLineIds: string[] = [];

    if (hasPurchase) {
      const pResult = await createPurchaseRecord(tx, {
        warehouseId: loc.warehouseId,
        branchId: loc.branchId,
        supplierId: supplierId!,
        paymentType: "later",
        generalTaxRate: null,
        generalDiscount: 0,
        shippingCost: 0,
        payments: [],
        lines: purchaseLinesInput,
        source: "stocking",
        stockingId: sid,
      });
      purchaseId = pResult.purchaseId;
      purchaseLineIds = pResult.lineIds;
    }

    await tx.insert(stockings).values({
      id: sid,
      type,
      branch_id: loc.branchId,
      warehouse_id: loc.warehouseId,
      showed_stock: showedStock != null ? toDecimalStr(showedStock, 3) : null,
      hide_stock: hideStock != null ? toDecimalStr(hideStock, 3) : null,
      supplier_id: supplierId,
      purchase_id: purchaseId,
    });

    if (type === "full" && loc.type === "branch") {
      const countedTotal = round3(
        lines.reduce((sum: number, l: any) => sum + toNum(l.countedQty, 0), 0)
      );
      await tx
        .update(branches)
        .set({
          stock: toDecimalStr(countedTotal, 3),
          showed_stock: toDecimalStr(toNum(showedStock, 0), 3),
          hide_stock: toDecimalStr(toNum(hideStock, 0), 3),
        })
        .where(eq(branches.id, loc.id));
    }

    let purchaseIdx = 0;
    for (let idx = 0; idx < lines.length; idx++) {
      const l = lines[idx];
      const serialDiff = lineSerialDiffs.get(idx) ?? { added: [], missing: [] };
      const diff = round3(toNum(l.countedQty, 0) - toNum(l.systemQty, 0));
      let createdWasteId: string | null = null;
      let linkedPurchaseLineId: string | null = null;

      if (l.adjustment === "purchase") {
        linkedPurchaseLineId = purchaseLineIds[purchaseIdx++] ?? null;
      } else if (l.adjustment === "edit") {
        await setStockQuantity(tx, {
          productId: l.productId,
          productValueId: l.productValueId ?? null,
          branchId: loc.branchId,
          warehouseId: loc.warehouseId,
          quantity: toNum(l.countedQty, 0),
          subdomain: req.subdomain,
        });
        if (serialDiff.missing.length > 0) {
          await moveSerials(tx, {
            productId: l.productId,
            serials: serialDiff.missing,
            toBranchId: null,
            toWarehouseId: null,
            status: "wasted",
          });
        }
        if (serialDiff.added.length > 0) {
          await addSerialsOnPurchase(tx, {
            productId: l.productId,
            productValueId: l.productValueId ?? null,
            branchId: loc.branchId,
            warehouseId: loc.warehouseId,
            purchaseLineId: sid,
            serials: serialDiff.added,
          });
        }
        const [prod] = await tx.select({ name: products.name }).from(products).where(eq(products.id, l.productId)).limit(1);
        await writeLedgerEntry(tx, {
          transactionType: "adjustment",
          actionType: diff > 0 ? "debit" : "credit",
          amount: 0,
          reference: sid,
          productId: l.productId,
          productName: prod ? extractLocalizedName(prod.name).name : "",
          sourceType: "stocking",
          sourceId: sid,
        });
        await writeStockMovement(tx, {
          productId: l.productId,
          productValueId: l.productValueId ?? null,
          type: "adjustment",
          direction: diff > 0 ? "in" : "out",
          quantity: Math.abs(diff),
          unitPrice: 0,
          total: 0,
          reference: sid,
          branchId: loc.branchId,
          warehouseId: loc.warehouseId,
          note: l.note ?? null,
          serials: l.serials ?? [],
          sourceType: "stocking",
          sourceId: sid,
        });
      } else if (l.adjustment === "waste") {
        const missingQty = Math.abs(diff);
        const avgCost =
          (await calculateAverageCost(tx, {
            locationType: loc.type,
            locationId: loc.id,
            productId: l.productId,
            productValueId: l.productValueId ?? null,
          })) ?? 0;
        await adjustStockQuantity(tx, {
          productId: l.productId,
          productValueId: l.productValueId ?? null,
          branchId: loc.branchId,
          warehouseId: loc.warehouseId,
          delta: -missingQty,
          subdomain: req.subdomain,
        });
        if (serialDiff.missing.length > 0) {
          await moveSerials(tx, {
            productId: l.productId,
            serials: serialDiff.missing,
            toBranchId: null,
            toWarehouseId: null,
            status: "wasted",
          });
        }
        createdWasteId = randomUUID();
        await tx.insert(wastedProducts).values({
          id: createdWasteId,
          product_id: l.productId,
          product_value_id: l.productValueId ?? null,
          quantity: toDecimalStr(missingQty, 3),
          serials: serialDiff.missing,
          branch_id: loc.branchId,
          warehouse_id: loc.warehouseId,
          note: l.note ?? null,
          unit_cost: toDecimalStr(avgCost, 2),
          stocking_id: sid,
        });
        const [prod] = await tx.select({ name: products.name }).from(products).where(eq(products.id, l.productId)).limit(1);
        const total = round2(missingQty * avgCost);
        await writeLedgerEntry(tx, {
          transactionType: "waste",
          actionType: "credit",
          amount: total,
          reference: createdWasteId,
          productId: l.productId,
          productName: prod ? extractLocalizedName(prod.name).name : "",
          sourceType: "waste",
          sourceId: createdWasteId,
        });
        await writeStockMovement(tx, {
          productId: l.productId,
          productValueId: l.productValueId ?? null,
          type: "waste",
          direction: "out",
          quantity: missingQty,
          unitPrice: avgCost,
          total,
          reference: createdWasteId,
          branchId: loc.branchId,
          warehouseId: loc.warehouseId,
          note: l.note ?? null,
          serials: l.serials ?? [],
          sourceType: "waste",
          sourceId: createdWasteId,
        });
      }

      await tx.insert(stockingLines).values({
        id: randomUUID(),
        stocking_id: sid,
        product_id: l.productId,
        product_value_id: l.productValueId ?? null,
        system_qty: toDecimalStr(toNum(l.systemQty, 0), 3),
        counted_qty: toDecimalStr(toNum(l.countedQty, 0), 3),
        difference: toDecimalStr(diff, 3),
        adjustment: l.adjustment,
        note: l.note ?? null,
        cost: l.cost != null ? toDecimalStr(l.cost, 2) : null,
        serials: l.serials ?? [],
        purchase_line_id: linkedPurchaseLineId,
        wasted_product_id: createdWasteId,
      });
    }

    return sid;
  });

  return getStockingByIdInternal(db, stockingId, res, 201);
}

async function getStockingByIdInternal(db: Request["db"], id: string, res: Response, code = 200) {
  const [row] = await db.select().from(stockings).where(eq(stockings.id, id)).limit(1);
  if (!row) throw new NotFound("Stocking record not found");
  const lines = await db.select().from(stockingLines).where(eq(stockingLines.stocking_id, id));
  return SuccessResponse(
    res,
    {
      id: row.id,
      type: row.type,
      branchId: row.branch_id ?? null,
      warehouseId: row.warehouse_id ?? null,
      showedStock: row.showed_stock !== null ? toNum(row.showed_stock) : null,
      hideStock: row.hide_stock !== null ? toNum(row.hide_stock) : null,
      supplierId: row.supplier_id ?? null,
      purchaseId: row.purchase_id ?? null,
      lines: lines.map((l) => ({
        id: l.id,
        productId: l.product_id,
        productValueId: l.product_value_id ?? null,
        systemQty: toNum(l.system_qty, 0),
        countedQty: toNum(l.counted_qty, 0),
        difference: toNum(l.difference, 0),
        adjustment: l.adjustment,
        note: l.note ?? null,
        cost: l.cost !== null ? toNum(l.cost) : null,
        serials: parseJsonArray(l.serials),
        purchaseId: l.purchase_line_id ? row.purchase_id : null,
        wastedProductId: l.wasted_product_id ?? null,
      })),
      createdAt: row.createdAt,
    },
    code
  );
}

export async function listStockings(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getListPagination(req);
  const { start, end } = parseDateRange(req.query.dateFrom, req.query.dateTo);
  const conditions = [];
  if (req.query.branchId) conditions.push(eq(stockings.branch_id, String(req.query.branchId)));
  if (req.query.warehouseId) conditions.push(eq(stockings.warehouse_id, String(req.query.warehouseId)));
  if (req.query.type) conditions.push(eq(stockings.type, String(req.query.type) as any));
  if (start) conditions.push(gte(stockings.createdAt, start));
  if (end) conditions.push(lte(stockings.createdAt, end));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(stockings)
    .where(whereClause);
  const rows = await db
    .select()
    .from(stockings)
    .where(whereClause)
    .orderBy(desc(stockings.createdAt))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        branchId: r.branch_id ?? null,
        warehouseId: r.warehouse_id ?? null,
        purchaseId: r.purchase_id ?? null,
        createdAt: r.createdAt,
      })),
      page,
      limit,
      total: Number(countRow?.total || 0),
    },
    200
  );
}

export async function getStockingById(req: Request, res: Response) {
  return getStockingByIdInternal(req.db, req.params.id, res, 200);
}
