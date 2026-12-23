import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, gte, like, lte, or, sql } from "drizzle-orm";
import {
  cashierShiftCashiers,
  cashierShifts,
  expenseCategories,
  expenses,
  financialAccounts,
  pointOfSaleFinancialAccounts,
} from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import {
  getListPagination,
  parseDateRange,
  round2,
  toDecimalStr,
  toNum,
} from "../../services/pos/helpers";
import {
  deleteLedgerEntriesBySource,
  writeLedgerEntry,
} from "../../services/pos/ledgerService";

async function formatExpense(db: Request["db"], row: typeof expenses.$inferSelect) {
  const [cat] = await db
    .select({ name: expenseCategories.name, nameAr: expenseCategories.name_ar })
    .from(expenseCategories)
    .where(eq(expenseCategories.id, row.expense_category_id))
    .limit(1);
  return {
    id: row.id,
    name: row.name,
    nameAr: row.name_ar,
    expenseCategoryId: row.expense_category_id,
    expenseCategoryName: cat?.name ?? null,
    expenseCategoryNameAr: cat?.nameAr ?? null,
    amount: toNum(row.amount, 0),
    pointOfSaleId: row.point_of_sale_id,
    cashierShiftId: row.cashier_shift_id,
    cashierId: row.cashier_id,
    financialAccountId: row.financial_account_id,
    note: row.note ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function validateExpenseRelations(
  db: Request["db"],
  data: {
    expenseCategoryId: string;
    pointOfSaleId: string;
    cashierShiftId: string;
    cashierId: string;
    financialAccountId: string;
  }
) {
  const [cat] = await db
    .select()
    .from(expenseCategories)
    .where(eq(expenseCategories.id, data.expenseCategoryId))
    .limit(1);
  if (!cat || cat.status !== "active") throw new BadRequest("Expense category must be active");

  const [cs] = await db
    .select()
    .from(cashierShifts)
    .where(eq(cashierShifts.id, data.cashierShiftId))
    .limit(1);
  if (!cs || cs.point_of_sale_id !== data.pointOfSaleId) {
    throw new BadRequest("cashierShiftId must belong to pointOfSaleId");
  }

  const [member] = await db
    .select({ id: cashierShiftCashiers.id })
    .from(cashierShiftCashiers)
    .where(
      and(
        eq(cashierShiftCashiers.cashier_shift_id, data.cashierShiftId),
        eq(cashierShiftCashiers.cashier_id, data.cashierId)
      )
    )
    .limit(1);
  if (!member) throw new BadRequest("cashierId must be a cashier on that worked shift");

  const [posAcc] = await db
    .select({ id: pointOfSaleFinancialAccounts.id })
    .from(pointOfSaleFinancialAccounts)
    .where(
      and(
        eq(pointOfSaleFinancialAccounts.point_of_sale_id, data.pointOfSaleId),
        eq(pointOfSaleFinancialAccounts.financial_account_id, data.financialAccountId)
      )
    )
    .limit(1);
  if (!posAcc) {
    throw new BadRequest("financialAccountId must be linked to that point of sale");
  }

  const [acc] = await db
    .select()
    .from(financialAccounts)
    .where(eq(financialAccounts.id, data.financialAccountId))
    .limit(1);
  if (!acc || acc.status !== "active") {
    throw new BadRequest("Financial account must be active");
  }
  return acc;
}

export async function listExpenses(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const { start, end } = parseDateRange(req.query.dateFrom, req.query.dateTo);
  const conditions = [];
  if (search) {
    conditions.push(or(like(expenses.name, `%${search}%`), like(expenses.name_ar, `%${search}%`))!);
  }
  if (req.query.pointOfSaleId) conditions.push(eq(expenses.point_of_sale_id, String(req.query.pointOfSaleId)));
  if (req.query.cashierId) conditions.push(eq(expenses.cashier_id, String(req.query.cashierId)));
  if (req.query.cashierShiftId) conditions.push(eq(expenses.cashier_shift_id, String(req.query.cashierShiftId)));
  if (req.query.expenseCategoryId) conditions.push(eq(expenses.expense_category_id, String(req.query.expenseCategoryId)));
  if (req.query.financialAccountId) conditions.push(eq(expenses.financial_account_id, String(req.query.financialAccountId)));
  if (start) conditions.push(gte(expenses.createdAt, start));
  if (end) conditions.push(lte(expenses.createdAt, end));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(expenses)
    .where(whereClause);
  const rows = await db
    .select()
    .from(expenses)
    .where(whereClause)
    .orderBy(desc(expenses.createdAt))
    .limit(limit)
    .offset(offset);

  const items = await Promise.all(rows.map((r) => formatExpense(db, r)));
  return SuccessResponse(res, { items, page, limit, total: Number(countRow?.total || 0) }, 200);
}

export async function getExpenseById(req: Request, res: Response) {
  const [row] = await req.db
    .select()
    .from(expenses)
    .where(eq(expenses.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Expense not found");
  return SuccessResponse(res, await formatExpense(req.db, row), 200);
}

async function syncShiftExpenseTotals(
  tx: Request["db"],
  cashierShiftId: string,
  cashierId: string
) {
  const [memberSum] = await tx
    .select({ total: sql<string>`COALESCE(SUM(${expenses.amount}), 0)` })
    .from(expenses)
    .where(
      and(
        eq(expenses.cashier_shift_id, cashierShiftId),
        eq(expenses.cashier_id, cashierId)
      )
    );
  const [shiftSum] = await tx
    .select({ total: sql<string>`COALESCE(SUM(${expenses.amount}), 0)` })
    .from(expenses)
    .where(eq(expenses.cashier_shift_id, cashierShiftId));

  await tx
    .update(cashierShiftCashiers)
    .set({ expenses_balance: toDecimalStr(round2(toNum(memberSum?.total, 0)), 2) })
    .where(
      and(
        eq(cashierShiftCashiers.cashier_shift_id, cashierShiftId),
        eq(cashierShiftCashiers.cashier_id, cashierId)
      )
    );
  await tx
    .update(cashierShifts)
    .set({ expenses_balance: toDecimalStr(round2(toNum(shiftSum?.total, 0)), 2) })
    .where(eq(cashierShifts.id, cashierShiftId));
}

export async function createExpense(req: Request, res: Response) {
  const db = req.db;
  const created = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const acc = await validateExpenseRelations(tx, req.body);
    const amount = round2(toNum(req.body.amount, 0));
    const nextBalance = round2(toNum(acc.balance, 0) - amount);
    if (nextBalance < 0) throw new ConflictError("Insufficient financial account balance");

    const id = randomUUID();
    await tx
      .update(financialAccounts)
      .set({ balance: toDecimalStr(nextBalance, 2) })
      .where(eq(financialAccounts.id, acc.id));

    await tx.insert(expenses).values({
      id,
      name: req.body.name,
      name_ar: req.body.nameAr,
      expense_category_id: req.body.expenseCategoryId,
      amount: toDecimalStr(amount, 2),
      point_of_sale_id: req.body.pointOfSaleId,
      cashier_shift_id: req.body.cashierShiftId,
      cashier_id: req.body.cashierId,
      financial_account_id: req.body.financialAccountId,
      note: req.body.note ?? null,
    });

    await writeLedgerEntry(tx, {
      transactionType: "expense",
      actionType: "credit",
      amount,
      reference: id,
      sourceType: "expense",
      sourceId: id,
    });

    await syncShiftExpenseTotals(tx, req.body.cashierShiftId, req.body.cashierId);

    const [row] = await tx.select().from(expenses).where(eq(expenses.id, id)).limit(1);
    return row;
  });

  return SuccessResponse(res, await formatExpense(db, created), 201);
}

export async function updateExpense(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const updated = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const [existing] = await tx.select().from(expenses).where(eq(expenses.id, id)).limit(1);
    if (!existing) throw new NotFound("Expense not found");

    const nextData = {
      expenseCategoryId: req.body.expenseCategoryId ?? existing.expense_category_id,
      pointOfSaleId: req.body.pointOfSaleId ?? existing.point_of_sale_id,
      cashierShiftId: req.body.cashierShiftId ?? existing.cashier_shift_id,
      cashierId: req.body.cashierId ?? existing.cashier_id,
      financialAccountId: req.body.financialAccountId ?? existing.financial_account_id,
    };
    await validateExpenseRelations(tx, nextData);

    const oldAmt = toNum(existing.amount, 0);
    const newAmt = req.body.amount !== undefined ? round2(toNum(req.body.amount, 0)) : oldAmt;

    // Restore old account balance first
    const [oldAcc] = await tx
      .select()
      .from(financialAccounts)
      .where(eq(financialAccounts.id, existing.financial_account_id))
      .limit(1);
    const restoredOld = round2(toNum(oldAcc.balance, 0) + oldAmt);

    if (existing.financial_account_id === nextData.financialAccountId) {
      const net = round2(restoredOld - newAmt);
      if (net < 0) throw new ConflictError("Insufficient financial account balance");
      await tx
        .update(financialAccounts)
        .set({ balance: toDecimalStr(net, 2) })
        .where(eq(financialAccounts.id, oldAcc.id));
    } else {
      const [newAcc] = await tx
        .select()
        .from(financialAccounts)
        .where(eq(financialAccounts.id, nextData.financialAccountId))
        .limit(1);
      const nextNewBal = round2(toNum(newAcc.balance, 0) - newAmt);
      if (nextNewBal < 0) throw new ConflictError("Insufficient financial account balance");
      await tx
        .update(financialAccounts)
        .set({ balance: toDecimalStr(restoredOld, 2) })
        .where(eq(financialAccounts.id, oldAcc.id));
      await tx
        .update(financialAccounts)
        .set({ balance: toDecimalStr(nextNewBal, 2) })
        .where(eq(financialAccounts.id, newAcc.id));
    }

    await tx
      .update(expenses)
      .set({
        name: req.body.name ?? existing.name,
        name_ar: req.body.nameAr ?? existing.name_ar,
        expense_category_id: nextData.expenseCategoryId,
        amount: toDecimalStr(newAmt, 2),
        point_of_sale_id: nextData.pointOfSaleId,
        cashier_shift_id: nextData.cashierShiftId,
        cashier_id: nextData.cashierId,
        financial_account_id: nextData.financialAccountId,
        note: req.body.note !== undefined ? req.body.note : existing.note,
      })
      .where(eq(expenses.id, id));

    await deleteLedgerEntriesBySource(tx, "expense", id);
    await writeLedgerEntry(tx, {
      transactionType: "expense",
      actionType: "credit",
      amount: newAmt,
      reference: id,
      sourceType: "expense",
      sourceId: id,
    });

    await syncShiftExpenseTotals(tx, existing.cashier_shift_id, existing.cashier_id);
    if (
      nextData.cashierShiftId !== existing.cashier_shift_id ||
      nextData.cashierId !== existing.cashier_id
    ) {
      await syncShiftExpenseTotals(tx, nextData.cashierShiftId, nextData.cashierId);
    }

    const [row] = await tx.select().from(expenses).where(eq(expenses.id, id)).limit(1);
    return row;
  });

  return SuccessResponse(res, await formatExpense(db, updated), 200);
}

export async function deleteExpense(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const [existing] = await tx.select().from(expenses).where(eq(expenses.id, id)).limit(1);
    if (!existing) throw new NotFound("Expense not found");

    const [acc] = await tx
      .select()
      .from(financialAccounts)
      .where(eq(financialAccounts.id, existing.financial_account_id))
      .limit(1);
    if (acc) {
      await tx
        .update(financialAccounts)
        .set({ balance: toDecimalStr(round2(toNum(acc.balance, 0) + toNum(existing.amount, 0)), 2) })
        .where(eq(financialAccounts.id, acc.id));
    }

    await deleteLedgerEntriesBySource(tx, "expense", id);
    await tx.delete(expenses).where(eq(expenses.id, id));
    await syncShiftExpenseTotals(tx, existing.cashier_shift_id, existing.cashier_id);
  });

  return SuccessResponse(res, { deleted: true }, 200);
}
