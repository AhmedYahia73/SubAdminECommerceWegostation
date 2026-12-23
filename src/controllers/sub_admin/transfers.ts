import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, lte, or, sql } from "drizzle-orm";
import {
  branches,
  products,
  transferLines,
  transfers,
  warehouseBranches,
  warehouses,
} from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { calculateAverageCost } from "../../services/pos/costService";
import {
  extractLocalizedName,
  generateNumericReference,
  getListPagination,
  parseDateRange,
  parseJsonArray,
  round2,
  round3,
  toDecimalStr,
  toNum,
} from "../../services/pos/helpers";
import { writeStockMovement } from "../../services/pos/movementService";
import {
  adjustStockQuantity,
  assertSerialsAtLocation,
  getStockRow,
  moveSerials,
  validateSerialsInput,
} from "../../services/pos/stockService";
import { resolveVariantsByProductIds, validateProductVariant } from "../../services/pos/variantService";

async function assertConnected(db: Request["db"], warehouseId: string, branchId: string) {
  const [wh] = await db.select().from(warehouses).where(eq(warehouses.id, warehouseId)).limit(1);
  if (!wh) throw new BadRequest("Warehouse not found");
  if (wh.all_branches) return;
  const [link] = await db
    .select({ id: warehouseBranches.id })
    .from(warehouseBranches)
    .where(
      and(
        eq(warehouseBranches.warehouse_id, warehouseId),
        eq(warehouseBranches.branch_id, branchId)
      )
    )
    .limit(1);
  if (!link) throw new BadRequest("Branch is not connected to this warehouse");
}

async function formatTransfer(db: Request["db"], row: typeof transfers.$inferSelect) {
  const lines = await db.select().from(transferLines).where(eq(transferLines.transfer_id, row.id));
  const prodIds = Array.from(new Set(lines.map((l) => l.product_id)));
  const [{ byVariantId }, prodRows] = await Promise.all([
    resolveVariantsByProductIds(db, prodIds),
    prodIds.length > 0
      ? db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, prodIds))
      : Promise.resolve([]),
  ]);
  const prodMap = new Map(prodRows.map((p) => [p.id, extractLocalizedName(p.name).name]));

  const fromType = row.from_branch_id ? "branch" : "warehouse";
  const fromId = (row.from_branch_id ?? row.from_warehouse_id)!;
  const toType = row.to_branch_id ? "branch" : "warehouse";
  const toId = (row.to_branch_id ?? row.to_warehouse_id)!;

  const [fromNameRow, toNameRow] = await Promise.all([
    fromType === "branch"
      ? db.select({ name: branches.name }).from(branches).where(eq(branches.id, fromId)).limit(1)
      : db.select({ name: warehouses.name }).from(warehouses).where(eq(warehouses.id, fromId)).limit(1),
    toType === "branch"
      ? db.select({ name: branches.name }).from(branches).where(eq(branches.id, toId)).limit(1)
      : db.select({ name: warehouses.name }).from(warehouses).where(eq(warehouses.id, toId)).limit(1),
  ]);

  return {
    id: row.id,
    reference: row.reference,
    fromType,
    fromId,
    fromName: fromNameRow[0]?.name ?? null,
    toType,
    toId,
    toName: toNameRow[0]?.name ?? null,
    reason: row.reason,
    status: row.status,
    lines: lines.map((l) => ({
      id: l.id,
      productId: l.product_id,
      productName: prodMap.get(l.product_id) ?? "",
      productValueId: l.product_value_id ?? null,
      attributes: l.product_value_id ? (byVariantId.get(l.product_value_id)?.attributes ?? []) : [],
      quantity: toNum(l.quantity, 0),
      unitCost: l.unit_cost !== null ? toNum(l.unit_cost) : null,
      serials: parseJsonArray(l.serials),
    })),
    createdAt: row.createdAt,
  };
}

export async function createTransfer(req: Request, res: Response) {
  const db = req.db;
  const { fromType, fromId, toType, toId, reason, lines } = req.body;

  if (fromType === toType && fromId === toId) {
    throw new BadRequest("Source and destination must be different locations");
  }

  const fromLoc = {
    branchId: fromType === "branch" ? fromId : null,
    warehouseId: fromType === "warehouse" ? fromId : null,
  };
  const toLoc = {
    branchId: toType === "branch" ? toId : null,
    warehouseId: toType === "warehouse" ? toId : null,
  };

  // Validate active status
  if (fromType === "branch") {
    const [b] = await db.select().from(branches).where(eq(branches.id, fromId)).limit(1);
    if (!b || b.status !== "active") throw new BadRequest("Source branch must be active");
  } else {
    const [w] = await db.select().from(warehouses).where(eq(warehouses.id, fromId)).limit(1);
    if (!w || w.status !== "active") throw new BadRequest("Source warehouse must be active");
  }
  if (toType === "branch") {
    const [b] = await db.select().from(branches).where(eq(branches.id, toId)).limit(1);
    if (!b || b.status !== "active") throw new BadRequest("Destination branch must be active");
  } else {
    const [w] = await db.select().from(warehouses).where(eq(warehouses.id, toId)).limit(1);
    if (!w || w.status !== "active") throw new BadRequest("Destination warehouse must be active");
  }

  if (fromType === "warehouse" && toType === "branch") {
    await assertConnected(db, fromId, toId);
  } else if (fromType === "branch" && toType === "warehouse") {
    await assertConnected(db, toId, fromId);
  }

  // Validate lines & serials first
  const prepared: Array<{
    prod: typeof products.$inferSelect;
    pvId: string | null;
    qty: number;
    serials: string[];
  }> = [];
  for (const raw of lines) {
    const [prod] = await db
      .select()
      .from(products)
      .where(eq(products.id, raw.productId))
      .limit(1);
    if (!prod) throw new BadRequest(`Product ${raw.productId} not found`);
    const pvId = await validateProductVariant(db, prod.id, raw.productValueId ?? null);
    const qty = round3(toNum(raw.quantity, 0));
    const serials = validateSerialsInput(Boolean(prod.has_serial), qty, raw.serials);
    if (serials.length > 0) {
      await assertSerialsAtLocation(db, {
        productId: prod.id,
        productValueId: pvId,
        branchId: fromLoc.branchId,
        warehouseId: fromLoc.warehouseId,
        serials,
      });
    }
    prepared.push({ prod, pvId, qty, serials });
  }

  const created = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const transferId = randomUUID();
    const reference = generateNumericReference();

    await tx.insert(transfers).values({
      id: transferId,
      reference,
      from_branch_id: fromLoc.branchId,
      from_warehouse_id: fromLoc.warehouseId,
      to_branch_id: toLoc.branchId,
      to_warehouse_id: toLoc.warehouseId,
      reason,
      status: "completed",
    });

    for (const item of prepared) {
      const sourceAvg =
        (await calculateAverageCost(tx, {
          locationType: fromType,
          locationId: fromId,
          productId: item.prod.id,
          productValueId: item.pvId,
        })) ?? 0;
      const sourceRow = await getStockRow(tx, item.prod.id, item.pvId, fromLoc);
      const destRow = await getStockRow(tx, item.prod.id, item.pvId, toLoc);
      const destLastCost =
        destRow?.last_cost == null && sourceRow?.last_cost != null
          ? toNum(sourceRow.last_cost)
          : undefined;

      const { newQty: sourceRemaining } = await adjustStockQuantity(tx, {
        productId: item.prod.id,
        productValueId: item.pvId,
        branchId: fromLoc.branchId,
        warehouseId: fromLoc.warehouseId,
        delta: -item.qty,
        subdomain: req.subdomain,
      });
      if (sourceRemaining === 0) {
        await adjustStockQuantity(tx, {
          productId: item.prod.id,
          productValueId: item.pvId,
          branchId: fromLoc.branchId,
          warehouseId: fromLoc.warehouseId,
          delta: 0,
          lastCost: null,
        });
      }

      await adjustStockQuantity(tx, {
        productId: item.prod.id,
        productValueId: item.pvId,
        branchId: toLoc.branchId,
        warehouseId: toLoc.warehouseId,
        delta: item.qty,
        lastCost: destLastCost,
      });

      if (item.serials.length > 0) {
        await moveSerials(tx, {
          productId: item.prod.id,
          serials: item.serials,
          toBranchId: toLoc.branchId,
          toWarehouseId: toLoc.warehouseId,
          status: "in_stock",
        });
      }

      await tx.insert(transferLines).values({
        id: randomUUID(),
        transfer_id: transferId,
        product_id: item.prod.id,
        product_value_id: item.pvId,
        quantity: toDecimalStr(item.qty, 3),
        unit_cost: toDecimalStr(sourceAvg, 2),
        serials: item.serials,
      });

      await writeStockMovement(tx, {
        productId: item.prod.id,
        productValueId: item.pvId,
        type: "transfer",
        direction: null,
        quantity: item.qty,
        unitPrice: sourceAvg,
        total: round2(sourceAvg * item.qty),
        reference,
        fromBranchId: fromLoc.branchId,
        fromWarehouseId: fromLoc.warehouseId,
        toBranchId: toLoc.branchId,
        toWarehouseId: toLoc.warehouseId,
        transferId,
        note: reason,
        serials: item.serials,
        sourceType: "transfer",
        sourceId: transferId,
      });
    }

    const [row] = await tx.select().from(transfers).where(eq(transfers.id, transferId)).limit(1);
    return row;
  });

  return SuccessResponse(res, await formatTransfer(db, created), 201);
}

export async function listTransfers(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getListPagination(req);
  const { start, end } = parseDateRange(req.query.dateFrom, req.query.dateTo);
  const conditions = [];

  if (req.query.fromType === "branch" && req.query.fromId) {
    conditions.push(eq(transfers.from_branch_id, String(req.query.fromId)));
  } else if (req.query.fromType === "warehouse" && req.query.fromId) {
    conditions.push(eq(transfers.from_warehouse_id, String(req.query.fromId)));
  }
  if (req.query.toType === "branch" && req.query.toId) {
    conditions.push(eq(transfers.to_branch_id, String(req.query.toId)));
  } else if (req.query.toType === "warehouse" && req.query.toId) {
    conditions.push(eq(transfers.to_warehouse_id, String(req.query.toId)));
  }
  if (start) conditions.push(gte(transfers.createdAt, start));
  if (end) conditions.push(lte(transfers.createdAt, end));
  if (req.query.productId) {
    const matched = await db
      .select({ tid: transferLines.transfer_id })
      .from(transferLines)
      .where(eq(transferLines.product_id, String(req.query.productId)));
    if (matched.length === 0) return SuccessResponse(res, { items: [], page, limit, total: 0 }, 200);
    conditions.push(inArray(transfers.id, Array.from(new Set(matched.map((m) => m.tid)))));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(transfers)
    .where(whereClause);
  const rows = await db
    .select()
    .from(transfers)
    .where(whereClause)
    .orderBy(desc(transfers.createdAt))
    .limit(limit)
    .offset(offset);

  const items = await Promise.all(rows.map((r) => formatTransfer(db, r)));
  return SuccessResponse(res, { items, page, limit, total: Number(countRow?.total || 0) }, 200);
}

export async function getTransferById(req: Request, res: Response) {
  const [row] = await req.db
    .select()
    .from(transfers)
    .where(eq(transfers.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Transfer not found");
  return SuccessResponse(res, await formatTransfer(req.db, row), 200);
}
