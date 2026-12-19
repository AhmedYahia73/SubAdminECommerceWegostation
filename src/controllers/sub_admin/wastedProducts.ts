import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { products, wastedProducts } from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { calculateAverageCost } from "../../services/pos/costService";
import {
  extractLocalizedName,
  extractSingleLocation,
  getListPagination,
  parseDateRange,
  round2,
  round3,
  toDecimalStr,
  toNum,
} from "../../services/pos/helpers";
import { deleteLedgerEntriesBySource, writeLedgerEntry } from "../../services/pos/ledgerService";
import { deleteStockMovementsBySource, writeStockMovement } from "../../services/pos/movementService";
import {
  adjustStockQuantity,
  assertSerialsAtLocation,
  moveSerials,
  validateSerialsInput,
} from "../../services/pos/stockService";
import { resolveVariantsByProductIds, validateProductVariant } from "../../services/pos/variantService";

async function formatWaste(db: Request["db"], row: typeof wastedProducts.$inferSelect) {
  const [{ byVariantId }, [prod]] = await Promise.all([
    resolveVariantsByProductIds(db, [row.product_id]),
    db.select({ id: products.id, name: products.name }).from(products).where(eq(products.id, row.product_id)).limit(1),
  ]);
  return {
    id: row.id,
    productId: row.product_id,
    productName: prod ? extractLocalizedName(prod.name).name : "",
    productValueId: row.product_value_id ?? null,
    attributes: row.product_value_id ? (byVariantId.get(row.product_value_id)?.attributes ?? []) : [],
    quantity: toNum(row.quantity, 0),
    serials: Array.isArray(row.serials) ? row.serials : [],
    branchId: row.branch_id ?? null,
    warehouseId: row.warehouse_id ?? null,
    note: row.note ?? null,
    unitCost: row.unit_cost !== null ? toNum(row.unit_cost) : null,
    stockingId: row.stocking_id ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listWastedProducts(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getListPagination(req);
  const { start, end } = parseDateRange(req.query.dateFrom, req.query.dateTo);
  const conditions = [];
  if (req.query.branchId) conditions.push(eq(wastedProducts.branch_id, String(req.query.branchId)));
  if (req.query.warehouseId) conditions.push(eq(wastedProducts.warehouse_id, String(req.query.warehouseId)));
  if (req.query.productId) conditions.push(eq(wastedProducts.product_id, String(req.query.productId)));
  if (start) conditions.push(gte(wastedProducts.createdAt, start));
  if (end) conditions.push(lte(wastedProducts.createdAt, end));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(wastedProducts)
    .where(whereClause);
  const rows = await db
    .select()
    .from(wastedProducts)
    .where(whereClause)
    .orderBy(desc(wastedProducts.createdAt))
    .limit(limit)
    .offset(offset);

  const items = await Promise.all(rows.map((r) => formatWaste(db, r)));
  return SuccessResponse(res, { items, page, limit, total: Number(countRow?.total || 0) }, 200);
}

export async function getWastedProductById(req: Request, res: Response) {
  const [row] = await req.db
    .select()
    .from(wastedProducts)
    .where(eq(wastedProducts.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Waste record not found");
  return SuccessResponse(res, await formatWaste(req.db, row), 200);
}

export async function createWastedProduct(req: Request, res: Response) {
  const db = req.db;
  const loc = extractSingleLocation(req.body.branchId, req.body.warehouseId);
  if (!loc) throw new BadRequest("Exactly one of branchId and warehouseId is required");

  const [prod] = await db
    .select()
    .from(products)
    .where(eq(products.id, req.body.productId))
    .limit(1);
  if (!prod) throw new BadRequest("Product not found");

  const pvId = await validateProductVariant(db, prod.id, req.body.productValueId ?? null);
  const qty = round3(toNum(req.body.quantity, 0));
  const serials = validateSerialsInput(Boolean(prod.has_serial), qty, req.body.serials);
  if (serials.length > 0) {
    await assertSerialsAtLocation(db, {
      productId: prod.id,
      productValueId: pvId,
      branchId: loc.branchId,
      warehouseId: loc.warehouseId,
      serials,
    });
  }

  const created = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const avgCost =
      (await calculateAverageCost(tx, {
        locationType: loc.type,
        locationId: loc.id,
        productId: prod.id,
        productValueId: pvId,
      })) ?? 0;

    await adjustStockQuantity(tx, {
      productId: prod.id,
      productValueId: pvId,
      branchId: loc.branchId,
      warehouseId: loc.warehouseId,
      delta: -qty,
    });

    if (serials.length > 0) {
      await moveSerials(tx, {
        productId: prod.id,
        serials,
        toBranchId: null,
        toWarehouseId: null,
        status: "wasted",
      });
    }

    const id = randomUUID();
    await tx.insert(wastedProducts).values({
      id,
      product_id: prod.id,
      product_value_id: pvId,
      quantity: toDecimalStr(qty, 3),
      serials,
      branch_id: loc.branchId,
      warehouse_id: loc.warehouseId,
      note: req.body.note ?? null,
      unit_cost: toDecimalStr(avgCost, 2),
      stocking_id: null,
    });

    const total = round2(qty * avgCost);
    await writeLedgerEntry(tx, {
      transactionType: "waste",
      actionType: "credit",
      amount: total,
      reference: id,
      productId: prod.id,
      productName: extractLocalizedName(prod.name).name,
      sourceType: "waste",
      sourceId: id,
    });

    await writeStockMovement(tx, {
      productId: prod.id,
      productValueId: pvId,
      type: "waste",
      direction: "out",
      quantity: qty,
      unitPrice: avgCost,
      total,
      reference: id,
      branchId: loc.branchId,
      warehouseId: loc.warehouseId,
      note: req.body.note ?? null,
      serials,
      sourceType: "waste",
      sourceId: id,
    });

    const [row] = await tx
      .select()
      .from(wastedProducts)
      .where(eq(wastedProducts.id, id))
      .limit(1);
    return row;
  });

  return SuccessResponse(res, await formatWaste(db, created), 201);
}

export async function updateWastedProduct(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const updated = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const [existing] = await tx
      .select()
      .from(wastedProducts)
      .where(eq(wastedProducts.id, id))
      .limit(1);
    if (!existing) throw new NotFound("Waste record not found");

    if (existing.stocking_id) {
      if (
        (req.body.productId && req.body.productId !== existing.product_id) ||
        (req.body.branchId !== undefined && req.body.branchId !== existing.branch_id) ||
        (req.body.warehouseId !== undefined && req.body.warehouseId !== existing.warehouse_id)
      ) {
        throw new BadRequest("Cannot change product or location on a stocking waste record");
      }
    }

    // Restore old stock & serials
    await adjustStockQuantity(tx, {
      productId: existing.product_id,
      productValueId: existing.product_value_id ?? null,
      branchId: existing.branch_id ?? null,
      warehouseId: existing.warehouse_id ?? null,
      delta: toNum(existing.quantity, 0),
    });
    const oldSerials = Array.isArray(existing.serials) ? existing.serials : [];
    if (oldSerials.length > 0) {
      await moveSerials(tx, {
        productId: existing.product_id,
        serials: oldSerials,
        toBranchId: existing.branch_id ?? null,
        toWarehouseId: existing.warehouse_id ?? null,
        status: "in_stock",
      });
    }

    const nextBranch =
      req.body.branchId !== undefined ? req.body.branchId : existing.branch_id;
    const nextWarehouse =
      req.body.warehouseId !== undefined ? req.body.warehouseId : existing.warehouse_id;
    const loc = extractSingleLocation(nextBranch, nextWarehouse);
    if (!loc) throw new BadRequest("Exactly one of branchId and warehouseId is required");

    const nextProdId = req.body.productId ?? existing.product_id;
    const [prod] = await tx.select().from(products).where(eq(products.id, nextProdId)).limit(1);
    if (!prod) throw new BadRequest("Product not found");
    const pvId = await validateProductVariant(
      tx,
      prod.id,
      req.body.productValueId !== undefined ? req.body.productValueId : existing.product_value_id
    );
    const nextQty =
      req.body.quantity !== undefined ? round3(toNum(req.body.quantity, 0)) : toNum(existing.quantity, 0);
    const nextSerials = validateSerialsInput(
      Boolean(prod.has_serial),
      nextQty,
      req.body.serials !== undefined ? req.body.serials : oldSerials
    );
    if (nextSerials.length > 0) {
      await assertSerialsAtLocation(tx, {
        productId: prod.id,
        productValueId: pvId,
        branchId: loc.branchId,
        warehouseId: loc.warehouseId,
        serials: nextSerials,
      });
    }

    const avgCost =
      (await calculateAverageCost(tx, {
        locationType: loc.type,
        locationId: loc.id,
        productId: prod.id,
        productValueId: pvId,
      })) ?? 0;

    await adjustStockQuantity(tx, {
      productId: prod.id,
      productValueId: pvId,
      branchId: loc.branchId,
      warehouseId: loc.warehouseId,
      delta: -nextQty,
    });
    if (nextSerials.length > 0) {
      await moveSerials(tx, {
        productId: prod.id,
        serials: nextSerials,
        toBranchId: null,
        toWarehouseId: null,
        status: "wasted",
      });
    }

    const nextNote = req.body.note !== undefined ? req.body.note : existing.note;
    await tx
      .update(wastedProducts)
      .set({
        product_id: prod.id,
        product_value_id: pvId,
        quantity: toDecimalStr(nextQty, 3),
        serials: nextSerials,
        branch_id: loc.branchId,
        warehouse_id: loc.warehouseId,
        note: nextNote,
        unit_cost: toDecimalStr(avgCost, 2),
      })
      .where(eq(wastedProducts.id, id));

    const total = round2(nextQty * avgCost);
    await deleteLedgerEntriesBySource(tx, "waste", id);
    await deleteStockMovementsBySource(tx, "waste", id);
    await writeLedgerEntry(tx, {
      transactionType: "waste",
      actionType: "credit",
      amount: total,
      reference: id,
      productId: prod.id,
      productName: extractLocalizedName(prod.name).name,
      sourceType: "waste",
      sourceId: id,
    });
    await writeStockMovement(tx, {
      productId: prod.id,
      productValueId: pvId,
      type: "waste",
      direction: "out",
      quantity: nextQty,
      unitPrice: avgCost,
      total,
      reference: id,
      branchId: loc.branchId,
      warehouseId: loc.warehouseId,
      note: nextNote,
      serials: nextSerials,
      sourceType: "waste",
      sourceId: id,
    });

    const [row] = await tx
      .select()
      .from(wastedProducts)
      .where(eq(wastedProducts.id, id))
      .limit(1);
    return row;
  });

  return SuccessResponse(res, await formatWaste(db, updated), 200);
}

export async function deleteWastedProduct(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const [existing] = await tx
      .select()
      .from(wastedProducts)
      .where(eq(wastedProducts.id, id))
      .limit(1);
    if (!existing) throw new NotFound("Waste record not found");

    await adjustStockQuantity(tx, {
      productId: existing.product_id,
      productValueId: existing.product_value_id ?? null,
      branchId: existing.branch_id ?? null,
      warehouseId: existing.warehouse_id ?? null,
      delta: toNum(existing.quantity, 0),
    });
    const serials = Array.isArray(existing.serials) ? existing.serials : [];
    if (serials.length > 0) {
      await moveSerials(tx, {
        productId: existing.product_id,
        serials,
        toBranchId: existing.branch_id ?? null,
        toWarehouseId: existing.warehouse_id ?? null,
        status: "in_stock",
      });
    }

    await deleteLedgerEntriesBySource(tx, "waste", id);
    await deleteStockMovementsBySource(tx, "waste", id);
    await tx.delete(wastedProducts).where(eq(wastedProducts.id, id));
  });

  return SuccessResponse(res, { deleted: true }, 200);
}
