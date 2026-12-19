import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { desc, eq, like, or, sql } from "drizzle-orm";
import { expenseCategories, expenses } from "../../models/schema";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getListPagination } from "../../services/pos/helpers";

function formatCat(row: typeof expenseCategories.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    nameAr: row.name_ar,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listExpenseCategories(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const whereClause = search
    ? or(
        like(expenseCategories.name, `%${search}%`),
        like(expenseCategories.name_ar, `%${search}%`)
      )
    : undefined;
  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(expenseCategories)
    .where(whereClause);
  const rows = await db
    .select()
    .from(expenseCategories)
    .where(whereClause)
    .orderBy(desc(expenseCategories.createdAt))
    .limit(limit)
    .offset(offset);
  return SuccessResponse(
    res,
    { items: rows.map(formatCat), page, limit, total: Number(countRow?.total || 0) },
    200
  );
}

export async function selectExpenseCategories(req: Request, res: Response) {
  const rows = await req.db
    .select({
      id: expenseCategories.id,
      name: expenseCategories.name,
      nameAr: expenseCategories.name_ar,
    })
    .from(expenseCategories)
    .where(eq(expenseCategories.status, "active"))
    .orderBy(expenseCategories.name);
  return SuccessResponse(res, rows, 200);
}

export async function getExpenseCategoryById(req: Request, res: Response) {
  const [row] = await req.db
    .select()
    .from(expenseCategories)
    .where(eq(expenseCategories.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Expense category not found");
  return SuccessResponse(res, formatCat(row), 200);
}

export async function createExpenseCategory(req: Request, res: Response) {
  const db = req.db;
  const id = randomUUID();
  await db.insert(expenseCategories).values({
    id,
    name: req.body.name,
    name_ar: req.body.nameAr,
    status: req.body.status,
  });
  const [created] = await db
    .select()
    .from(expenseCategories)
    .where(eq(expenseCategories.id, id))
    .limit(1);
  return SuccessResponse(res, formatCat(created), 201);
}

export async function updateExpenseCategory(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(expenseCategories)
    .where(eq(expenseCategories.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Expense category not found");

  const updateData: Partial<typeof expenseCategories.$inferInsert> = {};
  if (req.body.name !== undefined) updateData.name = req.body.name;
  if (req.body.nameAr !== undefined) updateData.name_ar = req.body.nameAr;
  if (req.body.status !== undefined) updateData.status = req.body.status;
  if (Object.keys(updateData).length > 0) {
    await db.update(expenseCategories).set(updateData).where(eq(expenseCategories.id, id));
  }
  const [updated] = await db
    .select()
    .from(expenseCategories)
    .where(eq(expenseCategories.id, id))
    .limit(1);
  return SuccessResponse(res, formatCat(updated), 200);
}

export async function deleteExpenseCategory(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(expenseCategories)
    .where(eq(expenseCategories.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Expense category not found");

  const [used] = await db
    .select({ id: expenses.id })
    .from(expenses)
    .where(eq(expenses.expense_category_id, id))
    .limit(1);
  if (used) throw new ConflictError("Cannot delete expense category still used by expenses");

  await db.delete(expenseCategories).where(eq(expenseCategories.id, id));
  return SuccessResponse(res, { deleted: true }, 200);
}
