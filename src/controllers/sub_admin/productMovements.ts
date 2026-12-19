import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, lte, or, sql } from "drizzle-orm";
import { branches, products, stockMovements, transfers, warehouses } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import {
  extractLocalizedName,
  getListPagination,
  parseDateRange,
  parseJsonArray,
  round2,
  round3,
  toIsoDate,
  toNum,
} from "../../services/pos/helpers";
import { resolveVariantsByProductIds } from "../../services/pos/variantService";

export async function getProductMovements(req: Request, res: Response) {
  const db = req.db;
  const productId = req.params.id;
  const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!prod) throw new NotFound("Product not found");

  const { page, limit, offset } = getListPagination(req);
  const { start, end } = parseDateRange(req.query.dateFrom, req.query.dateTo);
  const branchId = typeof req.query.branchId === "string" ? req.query.branchId.trim() : "";
  const warehouseId = typeof req.query.warehouseId === "string" ? req.query.warehouseId.trim() : "";
  const typeFilter = typeof req.query.type === "string" ? req.query.type.trim() : "";

  const baseConditions = [eq(stockMovements.product_id, productId)];
  if (start) baseConditions.push(gte(stockMovements.createdAt, start));
  if (end) baseConditions.push(lte(stockMovements.createdAt, end));
  if (branchId) {
    baseConditions.push(
      or(
        eq(stockMovements.branch_id, branchId),
        eq(stockMovements.from_branch_id, branchId),
        eq(stockMovements.to_branch_id, branchId)
      )!
    );
  }
  if (warehouseId) {
    baseConditions.push(
      or(
        eq(stockMovements.warehouse_id, warehouseId),
        eq(stockMovements.from_warehouse_id, warehouseId),
        eq(stockMovements.to_warehouse_id, warehouseId)
      )!
    );
  }

  // Summary across the whole filter (ignoring `type` filter)
  const summaryRows = await db
    .select({
      type: stockMovements.type,
      qty: sql<string>`COALESCE(SUM(${stockMovements.quantity}), 0)`,
      amt: sql<string>`COALESCE(SUM(${stockMovements.total}), 0)`,
    })
    .from(stockMovements)
    .where(and(...baseConditions))
    .groupBy(stockMovements.type);

  const salesSum = summaryRows.find((r) => r.type === "sale");
  const purchSum = summaryRows.find((r) => r.type === "purchase");

  const listConditions = [...baseConditions];
  if (typeFilter) listConditions.push(eq(stockMovements.type, typeFilter as any));
  const whereClause = and(...listConditions);

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(stockMovements)
    .where(whereClause);
  const rows = await db
    .select()
    .from(stockMovements)
    .where(whereClause)
    .orderBy(desc(stockMovements.createdAt))
    .limit(limit)
    .offset(offset);

  const branchIds = Array.from(
    new Set(
      rows
        .flatMap((r) => [r.branch_id, r.from_branch_id, r.to_branch_id])
        .filter(Boolean) as string[]
    )
  );
  const whIds = Array.from(
    new Set(
      rows
        .flatMap((r) => [r.warehouse_id, r.from_warehouse_id, r.to_warehouse_id])
        .filter(Boolean) as string[]
    )
  );
  const transferIds = Array.from(
    new Set(rows.map((r) => r.transfer_id).filter(Boolean) as string[])
  );

  const [branchRows, whRows, trRows, { byVariantId }] = await Promise.all([
    branchIds.length > 0
      ? db.select({ id: branches.id, name: branches.name }).from(branches).where(inArray(branches.id, branchIds))
      : Promise.resolve([]),
    whIds.length > 0
      ? db.select({ id: warehouses.id, name: warehouses.name }).from(warehouses).where(inArray(warehouses.id, whIds))
      : Promise.resolve([]),
    transferIds.length > 0
      ? db.select({ id: transfers.id, reason: transfers.reason }).from(transfers).where(inArray(transfers.id, transferIds))
      : Promise.resolve([]),
    resolveVariantsByProductIds(db, [productId]),
  ]);

  const branchMap = new Map(branchRows.map((b) => [b.id, b.name]));
  const whMap = new Map(whRows.map((w) => [w.id, w.name]));
  const trMap = new Map(trRows.map((t) => [t.id, t.reason]));

  const items = rows.map((r) => {
    const isTransfer = r.type === "transfer";
    let transferObj = null;
    if (isTransfer) {
      const fromType = r.from_branch_id ? "branch" : "warehouse";
      const fromId = (r.from_branch_id ?? r.from_warehouse_id)!;
      const toType = r.to_branch_id ? "branch" : "warehouse";
      const toId = (r.to_branch_id ?? r.to_warehouse_id)!;
      transferObj = {
        id: r.transfer_id ?? r.source_id,
        reason: (r.transfer_id ? trMap.get(r.transfer_id) : null) ?? r.note ?? "",
        from: {
          type: fromType,
          id: fromId,
          name: (fromType === "branch" ? branchMap.get(fromId) : whMap.get(fromId)) ?? null,
        },
        to: {
          type: toType,
          id: toId,
          name: (toType === "branch" ? branchMap.get(toId) : whMap.get(toId)) ?? null,
        },
      };
    }

    return {
      id: r.id,
      date: toIsoDate(r.createdAt),
      createdAt: r.createdAt,
      type: r.type,
      direction: isTransfer ? null : r.direction,
      quantity: toNum(r.quantity, 0),
      unitPrice: toNum(r.unit_price, 0),
      total: toNum(r.total, 0),
      reference: r.reference,
      branchId: isTransfer ? null : r.branch_id ?? null,
      branchName: isTransfer ? null : r.branch_id ? (branchMap.get(r.branch_id) ?? null) : null,
      warehouseId: isTransfer ? null : r.warehouse_id ?? null,
      warehouseName: isTransfer
        ? null
        : r.warehouse_id
          ? (whMap.get(r.warehouse_id) ?? null)
          : null,
      note: r.note ?? null,
      party:
        !isTransfer && r.party_type
          ? { type: r.party_type, id: r.party_id ?? null, name: r.party_name ?? null }
          : null,
      productValueId: r.product_value_id ?? null,
      attributes: r.product_value_id ? (byVariantId.get(r.product_value_id)?.attributes ?? []) : [],
      serials: parseJsonArray(r.serials),
      transfer: transferObj,
    };
  });

  return SuccessResponse(
    res,
    {
      product: { id: prod.id, name: extractLocalizedName(prod.name).name },
      sales: {
        quantity: round3(toNum(salesSum?.qty, 0)),
        amount: round2(toNum(salesSum?.amt, 0)),
      },
      purchases: {
        quantity: round3(toNum(purchSum?.qty, 0)),
        amount: round2(toNum(purchSum?.amt, 0)),
      },
      movements: {
        items,
        page,
        limit,
        total: Number(countRow?.total || 0),
      },
    },
    200
  );
}
