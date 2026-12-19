import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { desc, eq, like, or, sql } from "drizzle-orm";
import {
  branches,
  branchFinancialAccounts,
  expenses,
  financialAccounts,
  pointOfSaleFinancialAccounts,
  purchasePayments,
} from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { deleteImage, updateImage, uploadImage } from "../../services/imageService";
import { getListPagination, toDecimalStr, toNum } from "../../services/pos/helpers";

async function formatFinancialAccount(
  db: Request["db"],
  row: typeof financialAccounts.$inferSelect
) {
  const linkedBranches = await db
    .select({ id: branches.id, name: branches.name })
    .from(branchFinancialAccounts)
    .innerJoin(branches, eq(branchFinancialAccounts.branch_id, branches.id))
    .where(eq(branchFinancialAccounts.financial_account_id, row.id));

  return {
    id: row.id,
    name: row.name,
    nameAr: row.name_ar,
    startCash: toNum(row.start_cash, 0),
    balance: toNum(row.balance, 0),
    icon: row.icon ?? null,
    isDefault: Boolean(row.is_default),
    status: row.status,
    branches: linkedBranches,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listFinancialAccounts(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const whereClause = search
    ? or(
        like(financialAccounts.name, `%${search}%`),
        like(financialAccounts.name_ar, `%${search}%`)
      )
    : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(financialAccounts)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(financialAccounts)
    .where(whereClause)
    .orderBy(desc(financialAccounts.is_default), desc(financialAccounts.createdAt))
    .limit(limit)
    .offset(offset);

  const items = await Promise.all(rows.map((r) => formatFinancialAccount(db, r)));
  return SuccessResponse(res, { items, page, limit, total }, 200);
}

export async function selectFinancialAccounts(req: Request, res: Response) {
  const rows = await req.db
    .select({
      id: financialAccounts.id,
      name: financialAccounts.name,
      nameAr: financialAccounts.name_ar,
      isDefault: financialAccounts.is_default,
    })
    .from(financialAccounts)
    .where(eq(financialAccounts.status, "active"))
    .orderBy(desc(financialAccounts.is_default), financialAccounts.name);
  return SuccessResponse(res, rows, 200);
}

export async function getFinancialAccountById(req: Request, res: Response) {
  const db = req.db;
  const [row] = await db
    .select()
    .from(financialAccounts)
    .where(eq(financialAccounts.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Financial account not found");
  return SuccessResponse(res, await formatFinancialAccount(db, row), 200);
}

export async function createFinancialAccount(req: Request, res: Response) {
  const db = req.db;
  const { name, nameAr, startCash, icon, status } = req.body;

  let iconUrl: string | null = null;
  if (req.file || (icon && String(icon).trim())) {
    iconUrl = (await uploadImage(req, req.file || icon, "uploads")) || null;
  }

  const id = randomUUID();
  const cashStr = toDecimalStr(toNum(startCash, 0), 2);
  await db.insert(financialAccounts).values({
    id,
    name,
    name_ar: nameAr,
    start_cash: cashStr,
    balance: cashStr,
    icon: iconUrl,
    is_default: false,
    status,
  });

  const [created] = await db
    .select()
    .from(financialAccounts)
    .where(eq(financialAccounts.id, id))
    .limit(1);
  return SuccessResponse(res, await formatFinancialAccount(db, created), 201);
}

export async function updateFinancialAccount(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(financialAccounts)
    .where(eq(financialAccounts.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Financial account not found");

  const { name, nameAr, startCash, icon, status } = req.body;
  const updateData: Partial<typeof financialAccounts.$inferInsert> = {};

  if (name !== undefined) updateData.name = name;
  if (nameAr !== undefined) updateData.name_ar = nameAr;
  if (status !== undefined) updateData.status = status;

  if (startCash !== undefined) {
    const [exp] = await db
      .select({ id: expenses.id })
      .from(expenses)
      .where(eq(expenses.financial_account_id, id))
      .limit(1);
    const [pay] = await db
      .select({ id: purchasePayments.id })
      .from(purchasePayments)
      .where(eq(purchasePayments.financial_account_id, id))
      .limit(1);
    if (exp || pay) {
      throw new BadRequest("startCash cannot be changed after an expense or purchase payment");
    }
    const cashStr = toDecimalStr(toNum(startCash, 0), 2);
    updateData.start_cash = cashStr;
    updateData.balance = cashStr;
  }

  if (req.file) {
    updateData.icon = (await updateImage(req, req.file, "uploads", existing.icon)) || null;
  } else if (icon !== undefined && icon !== existing.icon) {
    if (icon === null || String(icon).trim() === "") {
      await deleteImage(existing.icon);
      updateData.icon = null;
    } else {
      updateData.icon = (await updateImage(req, icon, "uploads", existing.icon)) || null;
    }
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(financialAccounts).set(updateData).where(eq(financialAccounts.id, id));
  }

  const [updated] = await db
    .select()
    .from(financialAccounts)
    .where(eq(financialAccounts.id, id))
    .limit(1);
  return SuccessResponse(res, await formatFinancialAccount(db, updated), 200);
}

export async function deleteFinancialAccount(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(financialAccounts)
    .where(eq(financialAccounts.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Financial account not found");

  if (existing.is_default) {
    throw new ConflictError("The default Cash account cannot be deleted; disable its status instead");
  }

  const [[bLink], [posLink], [exp], [pay]] = await Promise.all([
    db
      .select({ id: branchFinancialAccounts.id })
      .from(branchFinancialAccounts)
      .where(eq(branchFinancialAccounts.financial_account_id, id))
      .limit(1),
    db
      .select({ id: pointOfSaleFinancialAccounts.id })
      .from(pointOfSaleFinancialAccounts)
      .where(eq(pointOfSaleFinancialAccounts.financial_account_id, id))
      .limit(1),
    db
      .select({ id: expenses.id })
      .from(expenses)
      .where(eq(expenses.financial_account_id, id))
      .limit(1),
    db
      .select({ id: purchasePayments.id })
      .from(purchasePayments)
      .where(eq(purchasePayments.financial_account_id, id))
      .limit(1),
  ]);

  if (bLink || posLink || exp || pay) {
    throw new ConflictError("Financial account is still in use and cannot be deleted");
  }

  await deleteImage(existing.icon);
  await db.delete(financialAccounts).where(eq(financialAccounts.id, id));
  return SuccessResponse(res, { deleted: true }, 200);
}
