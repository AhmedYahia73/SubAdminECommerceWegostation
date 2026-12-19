import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, gt, inArray, like, or, sql } from "drizzle-orm";
import {
  branches,
  productStock,
  purchases,
  stockings,
  transfers,
  warehouseBranches,
  warehouses,
  wastedProducts,
} from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getListPagination, toNum } from "../../services/pos/helpers";

async function formatWarehouse(db: Request["db"], row: typeof warehouses.$inferSelect) {
  const links = row.all_branches
    ? []
    : await db
        .select({ id: branches.id, name: branches.name })
        .from(warehouseBranches)
        .innerJoin(branches, eq(warehouseBranches.branch_id, branches.id))
        .where(eq(warehouseBranches.warehouse_id, row.id));

  return {
    id: row.id,
    name: row.name,
    nameAr: row.name_ar,
    allBranches: Boolean(row.all_branches),
    branchIds: links.map((l) => l.id),
    branches: links,
    status: row.status,
    stock: toNum(row.stock, 0),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listWarehouses(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const whereClause = search
    ? or(like(warehouses.name, `%${search}%`), like(warehouses.name_ar, `%${search}%`))
    : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(warehouses)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(warehouses)
    .where(whereClause)
    .orderBy(desc(warehouses.createdAt))
    .limit(limit)
    .offset(offset);

  const items = await Promise.all(rows.map((r) => formatWarehouse(db, r)));
  return SuccessResponse(res, { items, page, limit, total }, 200);
}

export async function selectWarehouses(req: Request, res: Response) {
  const rows = await req.db
    .select({ id: warehouses.id, name: warehouses.name, nameAr: warehouses.name_ar })
    .from(warehouses)
    .where(eq(warehouses.status, "active"))
    .orderBy(warehouses.name);
  return SuccessResponse(res, rows, 200);
}

export async function getWarehouseById(req: Request, res: Response) {
  const db = req.db;
  const [row] = await db
    .select()
    .from(warehouses)
    .where(eq(warehouses.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Warehouse not found");
  return SuccessResponse(res, await formatWarehouse(db, row), 200);
}

async function syncWarehouseBranches(db: Request["db"], warehouseId: string, branchIds: string[]) {
  const uniqueIds = Array.from(new Set(branchIds));
  if (uniqueIds.length > 0) {
    const found = await db
      .select({ id: branches.id })
      .from(branches)
      .where(inArray(branches.id, uniqueIds));
    if (found.length !== uniqueIds.length) {
      throw new BadRequest("One or more branchIds do not belong to this store");
    }
  }
  await db.delete(warehouseBranches).where(eq(warehouseBranches.warehouse_id, warehouseId));
  if (uniqueIds.length > 0) {
    await db
      .insert(warehouseBranches)
      .values(uniqueIds.map((bid) => ({ warehouse_id: warehouseId, branch_id: bid })));
  }
}

export async function createWarehouse(req: Request, res: Response) {
  const db = req.db;
  const { name, nameAr, branchIds, status } = req.body;
  const allBranches = branchIds.length === 0;
  const id = randomUUID();
  await db.insert(warehouses).values({
    id,
    name,
    name_ar: nameAr,
    all_branches: allBranches,
    status,
    stock: "0.000",
  });
  if (!allBranches) {
    await syncWarehouseBranches(db, id, branchIds);
  }
  const [created] = await db.select().from(warehouses).where(eq(warehouses.id, id)).limit(1);
  return SuccessResponse(res, await formatWarehouse(db, created), 201);
}

export async function updateWarehouse(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(warehouses).where(eq(warehouses.id, id)).limit(1);
  if (!existing) throw new NotFound("Warehouse not found");

  const { name, nameAr, branchIds, status } = req.body;
  const updateData: Partial<typeof warehouses.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (nameAr !== undefined) updateData.name_ar = nameAr;
  if (status !== undefined) updateData.status = status;
  if (branchIds !== undefined) {
    updateData.all_branches = branchIds.length === 0;
    await syncWarehouseBranches(db, id, branchIds);
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(warehouses).set(updateData).where(eq(warehouses.id, id));
  }
  const [updated] = await db.select().from(warehouses).where(eq(warehouses.id, id)).limit(1);
  return SuccessResponse(res, await formatWarehouse(db, updated), 200);
}

export async function deleteWarehouse(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(warehouses).where(eq(warehouses.id, id)).limit(1);
  if (!existing) throw new NotFound("Warehouse not found");

  const [stockRow] = await db
    .select({ id: productStock.id })
    .from(productStock)
    .where(and(eq(productStock.warehouse_id, id), gt(productStock.quantity, "0.000")))
    .limit(1);
  if (stockRow) throw new ConflictError("Cannot delete warehouse with stock greater than 0");

  const [tr] = await db
    .select({ id: transfers.id })
    .from(transfers)
    .where(or(eq(transfers.from_warehouse_id, id), eq(transfers.to_warehouse_id, id)))
    .limit(1);
  if (tr) throw new ConflictError("Cannot delete warehouse used in transfers");

  const [[purchaseRow], [wasteRow], [stockingRow]] = await Promise.all([
    db.select({ id: purchases.id }).from(purchases).where(eq(purchases.warehouse_id, id)).limit(1),
    db.select({ id: wastedProducts.id }).from(wastedProducts).where(eq(wastedProducts.warehouse_id, id)).limit(1),
    db.select({ id: stockings.id }).from(stockings).where(eq(stockings.warehouse_id, id)).limit(1),
  ]);
  if (purchaseRow || wasteRow || stockingRow) {
    throw new ConflictError("Cannot delete warehouse referenced by purchases, waste, or stocking records");
  }

  await db.delete(warehouses).where(eq(warehouses.id, id));
  return SuccessResponse(res, { deleted: true }, 200);
}
