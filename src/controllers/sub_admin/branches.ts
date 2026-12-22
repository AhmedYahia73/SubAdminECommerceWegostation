import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, gt, inArray, like, or, sql } from "drizzle-orm";
import {
  branches,
  branchFinancialAccounts,
  financialAccounts,
  pointOfSaleFinancialAccounts,
  pointsOfSale,
  productStock,
  purchases,
  stockings,
  transfers,
  wastedProducts,
} from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getListPagination, toDecimalStr, toNum } from "../../services/pos/helpers";
import { ensureAndGetDefaultCashAccount } from "../../services/pos/defaultCashService";

async function formatBranch(db: Request["db"], row: typeof branches.$inferSelect) {
  const links = await db
    .select({
      id: financialAccounts.id,
      name: financialAccounts.name,
      nameAr: financialAccounts.name_ar,
      isDefault: financialAccounts.is_default,
      status: financialAccounts.status,
    })
    .from(branchFinancialAccounts)
    .innerJoin(
      financialAccounts,
      eq(branchFinancialAccounts.financial_account_id, financialAccounts.id)
    )
    .where(eq(branchFinancialAccounts.branch_id, row.id));

  return {
    id: row.id,
    name: row.name,
    nameAr: row.name_ar,
    status: row.status,
    lat: row.lat !== null ? toNum(row.lat) : null,
    lng: row.lng !== null ? toNum(row.lng) : null,
    stock: toNum(row.stock, 0),
    showedStock: toNum(row.showed_stock, 0),
    hideStock: toNum(row.hide_stock, 0),
    financialAccountIds: links.map((l) => l.id),
    financialAccounts: links,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listBranches(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const whereClause = search
    ? or(like(branches.name, `%${search}%`), like(branches.name_ar, `%${search}%`))
    : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(branches)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(branches)
    .where(whereClause)
    .orderBy(desc(branches.createdAt))
    .limit(limit)
    .offset(offset);

  const items = await Promise.all(rows.map((r) => formatBranch(db, r)));
  return SuccessResponse(res, { items, page, limit, total }, 200);
}

export async function selectBranches(req: Request, res: Response) {
  const rows = await req.db
    .select({ id: branches.id, name: branches.name, nameAr: branches.name_ar })
    .from(branches)
    .where(eq(branches.status, "active"))
    .orderBy(branches.name);
  return SuccessResponse(res, rows, 200);
}

export async function getBranchById(req: Request, res: Response) {
  const db = req.db;
  const [row] = await db.select().from(branches).where(eq(branches.id, req.params.id)).limit(1);
  if (!row) throw new NotFound("Branch not found");
  return SuccessResponse(res, await formatBranch(db, row), 200);
}

async function resolveBranchAccountIds(
  db: Request["db"],
  requestedIds: string[]
): Promise<string[]> {
  const uniqueIds = Array.from(new Set(requestedIds));
  if (uniqueIds.length > 0) {
    const found = await db
      .select({ id: financialAccounts.id })
      .from(financialAccounts)
      .where(inArray(financialAccounts.id, uniqueIds));
    if (found.length !== uniqueIds.length) {
      throw new BadRequest("One or more financialAccountIds do not belong to this store");
    }
  }
  const defaultCash = await ensureAndGetDefaultCashAccount(db);
  if (!uniqueIds.includes(defaultCash.id)) {
    uniqueIds.push(defaultCash.id);
  }
  return uniqueIds;
}

export async function createBranch(req: Request, res: Response) {
  const db = req.db;
  const { name, nameAr, financialAccountIds, status, lat, lng } = req.body;
  const accountIds = await resolveBranchAccountIds(db, financialAccountIds);

  const id = randomUUID();
  await db.insert(branches).values({
    id,
    name,
    name_ar: nameAr,
    status,
    lat: lat != null ? String(lat) : null,
    lng: lng != null ? String(lng) : null,
    stock: "0.000",
    showed_stock: "0.000",
    hide_stock: "0.000",
  } as any);

  if (accountIds.length > 0) {
    await db.insert(branchFinancialAccounts).values(
      accountIds.map((aid) => ({
        branch_id: id,
        financial_account_id: aid,
      }))
    );
  }

  const [created] = await db.select().from(branches).where(eq(branches.id, id)).limit(1);
  return SuccessResponse(res, await formatBranch(db, created), 201);
}

export async function updateBranch(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(branches).where(eq(branches.id, id)).limit(1);
  if (!existing) throw new NotFound("Branch not found");

  const { name, nameAr, financialAccountIds, status, lat, lng } = req.body;

  if (financialAccountIds !== undefined) {
    const nextIds = await resolveBranchAccountIds(db, financialAccountIds);
    const currentLinks = await db
      .select({ aid: branchFinancialAccounts.financial_account_id })
      .from(branchFinancialAccounts)
      .where(eq(branchFinancialAccounts.branch_id, id));
    const removedIds = currentLinks.map((c) => c.aid).filter((aid) => !nextIds.includes(aid));

    if (removedIds.length > 0) {
      const posRows = await db
        .select({ id: pointsOfSale.id })
        .from(pointsOfSale)
        .where(eq(pointsOfSale.branch_id, id));
      if (posRows.length > 0) {
        const posLinks = await db
          .select({ id: pointOfSaleFinancialAccounts.id })
          .from(pointOfSaleFinancialAccounts)
          .where(
            and(
              inArray(
                pointOfSaleFinancialAccounts.point_of_sale_id,
                posRows.map((p) => p.id)
              ),
              inArray(pointOfSaleFinancialAccounts.financial_account_id, removedIds)
            )
          )
          .limit(1);
        if (posLinks.length > 0) {
          throw new ConflictError(
            "Cannot remove a financial account still used by a point of sale on this branch"
          );
        }
      }
    }

    await db.delete(branchFinancialAccounts).where(eq(branchFinancialAccounts.branch_id, id));
    if (nextIds.length > 0) {
      await db.insert(branchFinancialAccounts).values(
        nextIds.map((aid) => ({
          branch_id: id,
          financial_account_id: aid,
        }))
      );
    }
  }

  const updateData: Partial<typeof branches.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (nameAr !== undefined) updateData.name_ar = nameAr;
  if (status !== undefined) updateData.status = status;
  if (lat !== undefined) updateData.lat = lat === null ? null : String(lat);
  if (lng !== undefined) updateData.lng = lng === null ? null : String(lng);

  if (Object.keys(updateData).length > 0) {
    await db.update(branches).set(updateData).where(eq(branches.id, id));
  }

  const [updated] = await db.select().from(branches).where(eq(branches.id, id)).limit(1);
  return SuccessResponse(res, await formatBranch(db, updated), 200);
}

export async function deleteBranch(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(branches).where(eq(branches.id, id)).limit(1);
  if (!existing) throw new NotFound("Branch not found");

  const posRows = await db
    .select({ id: pointsOfSale.id })
    .from(pointsOfSale)
    .where(eq(pointsOfSale.branch_id, id));
  if (posRows.length > 0) {
    throw new ConflictError("Cannot delete branch with points of sale");
  }

  const [stockRow] = await db
    .select({ id: productStock.id })
    .from(productStock)
    .where(and(eq(productStock.branch_id, id), gt(productStock.quantity, "0.000")))
    .limit(1);
  if (stockRow) {
    throw new ConflictError("Cannot delete branch with stock greater than 0");
  }

  const [transferRow] = await db
    .select({ id: transfers.id })
    .from(transfers)
    .where(or(eq(transfers.from_branch_id, id), eq(transfers.to_branch_id, id)))
    .limit(1);
  if (transferRow) {
    throw new ConflictError("Cannot delete branch used in transfers");
  }

  const [[purchaseRow], [wasteRow], [stockingRow]] = await Promise.all([
    db.select({ id: purchases.id }).from(purchases).where(eq(purchases.branch_id, id)).limit(1),
    db.select({ id: wastedProducts.id }).from(wastedProducts).where(eq(wastedProducts.branch_id, id)).limit(1),
    db.select({ id: stockings.id }).from(stockings).where(eq(stockings.branch_id, id)).limit(1),
  ]);
  if (purchaseRow || wasteRow || stockingRow) {
    throw new ConflictError("Cannot delete branch referenced by purchases, waste, or stocking records");
  }

  await db.delete(branches).where(eq(branches.id, id));
  return SuccessResponse(res, { deleted: true }, 200);
}
