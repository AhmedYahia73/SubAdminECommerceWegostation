import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, eq, sql } from "drizzle-orm";
import {
  cashierShiftCashiers,
  cashierShifts,
  expenseCategories,
  expenses,
  financialAccounts,
  pointOfSaleFinancialAccounts,
  products,
  wastedProducts,
} from "../../models/schema";
import { BadRequest, ConflictError } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { round2, toDecimalStr, toNum } from "../../services/pos/helpers";
import { writeLedgerEntry } from "../../services/pos/ledgerService";
import {
  adjustStockQuantity,
  assertSerialsAtLocation,
  getStockRow,
  moveSerials,
  validateSerialsInput,
} from "../../services/pos/stockService";
import { validateProductVariant } from "../../services/pos/variantService";
import { writeStockMovement } from "../../services/pos/movementService";

export async function selectPosExpenseCategories(req: Request, res: Response) {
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

export async function createPosExpense(req: Request, res: Response) {
  const db = req.db;
  const c = req.cashier!;
  const { name, nameAr, expenseCategoryId, amount, financialAccountId, note } = req.body as {
    name: string;
    nameAr: string;
    expenseCategoryId: string;
    amount: number;
    financialAccountId: string;
    note?: string | null;
  };

  const amt = round2(toNum(amount, 0));

  const created = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];

    const [cat] = await tx
      .select()
      .from(expenseCategories)
      .where(eq(expenseCategories.id, expenseCategoryId))
      .limit(1);
    if (!cat || cat.status !== "active") {
      throw new BadRequest("Expense category must be active");
    }

    const [posAcc] = await tx
      .select({ id: pointOfSaleFinancialAccounts.id })
      .from(pointOfSaleFinancialAccounts)
      .where(
        and(
          eq(pointOfSaleFinancialAccounts.point_of_sale_id, c.pointOfSaleId!),
          eq(pointOfSaleFinancialAccounts.financial_account_id, financialAccountId)
        )
      )
      .limit(1);
    if (!posAcc) {
      throw new BadRequest("financialAccountId must be linked to this point of sale");
    }

    const [acc] = await tx
      .select()
      .from(financialAccounts)
      .where(eq(financialAccounts.id, financialAccountId))
      .limit(1);
    if (!acc || acc.status !== "active") {
      throw new BadRequest("Financial account must be active");
    }

    const nextBal = round2(toNum(acc.balance, 0) - amt);
    if (nextBal < 0) throw new ConflictError("Insufficient financial account balance");

    await tx
      .update(financialAccounts)
      .set({ balance: toDecimalStr(nextBal, 2) })
      .where(eq(financialAccounts.id, acc.id));

    const id = randomUUID();
    await tx.insert(expenses).values({
      id,
      name: name.trim(),
      name_ar: nameAr.trim(),
      expense_category_id: expenseCategoryId,
      amount: toDecimalStr(amt, 2),
      point_of_sale_id: c.pointOfSaleId!,
      cashier_shift_id: c.cashierShiftId!,
      cashier_id: c.id,
      financial_account_id: financialAccountId,
      note: note ?? null,
    });

    await writeLedgerEntry(tx, {
      transactionType: "expense",
      actionType: "credit",
      amount: amt,
      reference: id,
      sourceType: "expense",
      sourceId: id,
    });

    // Update shift & cashier expenses_balance
    await tx
      .update(cashierShiftCashiers)
      .set({
        expenses_balance: sql`${cashierShiftCashiers.expenses_balance} + ${toDecimalStr(amt, 2)}`,
      })
      .where(
        and(
          eq(cashierShiftCashiers.cashier_shift_id, c.cashierShiftId!),
          eq(cashierShiftCashiers.cashier_id, c.id)
        )
      );
    await tx
      .update(cashierShifts)
      .set({
        expenses_balance: sql`${cashierShifts.expenses_balance} + ${toDecimalStr(amt, 2)}`,
      })
      .where(eq(cashierShifts.id, c.cashierShiftId!));

    const [row] = await tx.select().from(expenses).where(eq(expenses.id, id)).limit(1);
    return {
      id: row.id,
      name: row.name,
      nameAr: row.name_ar,
      expenseCategoryId: row.expense_category_id,
      expenseCategoryName: cat.name,
      expenseCategoryNameAr: cat.name_ar,
      amount: toNum(row.amount, 0),
      pointOfSaleId: row.point_of_sale_id,
      cashierShiftId: row.cashier_shift_id,
      cashierId: row.cashier_id,
      financialAccountId: row.financial_account_id,
      note: row.note ?? null,
      createdAt: row.createdAt,
    };
  });

  return SuccessResponse(res, created, 201);
}

/**
 * Requires `isManager: true` (enforced via requirePosManager middleware).
 */
export async function createPosWaste(req: Request, res: Response) {
  const db = req.db;
  const branchId = req.cashier!.branchId!;
  const { productId, productValueId, quantity, serials, note } = req.body as {
    productId: string;
    productValueId?: string | null;
    quantity: number;
    serials?: string[];
    note?: string | null;
  };

  const qty = toNum(quantity, 0);
  const serialList = Array.isArray(serials) ? serials : [];

  const created = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const [prod] = await tx
      .select()
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);
    if (!prod) throw new BadRequest("Product not found");

    const normalizedVariantId = await validateProductVariant(
      tx,
      productId,
      productValueId ?? null
    );
    const validSerials = validateSerialsInput(Boolean(prod.has_serial), qty, serialList);

    const loc = { branchId, warehouseId: null as string | null };
    const stockRow = await getStockRow(tx, productId, normalizedVariantId, loc);
    const avgCost = stockRow?.last_cost ? toNum(stockRow.last_cost, 0) : 0;

    if (Boolean(prod.has_serial)) {
      await assertSerialsAtLocation(tx, {
        productId,
        productValueId: normalizedVariantId,
        branchId,
        warehouseId: null,
        serials: validSerials,
      });
      await moveSerials(tx, {
        productId,
        serials: validSerials,
        toBranchId: branchId,
        toWarehouseId: null,
        status: "wasted",
      });
    }

    await adjustStockQuantity(tx, {
      productId,
      productValueId: normalizedVariantId,
      branchId,
      warehouseId: null,
      delta: -qty,
      subdomain: req.subdomain,
    });

    const id = randomUUID();
    await tx.insert(wastedProducts).values({
      id,
      product_id: productId,
      product_value_id: normalizedVariantId,
      quantity: toDecimalStr(qty, 3),
      serials: serialList,
      branch_id: branchId,
      warehouse_id: null,
      note: note ?? null,
      stocking_id: null,
    });

    const totalVal = round2(qty * avgCost);
    await writeLedgerEntry(tx, {
      transactionType: "waste",
      actionType: "credit",
      amount: totalVal,
      reference: id,
      productId,
      sourceType: "waste",
      sourceId: id,
    });

    await writeStockMovement(tx, {
      productId,
      productValueId: normalizedVariantId,
      type: "waste",
      direction: "out",
      quantity: qty,
      unitPrice: avgCost,
      total: totalVal,
      reference: id,
      branchId,
      note: note ?? null,
      serials: serialList,
      sourceType: "waste",
      sourceId: id,
    });

    return {
      id,
      productId,
      productValueId: normalizedVariantId,
      quantity: qty,
      serials: serialList,
      branchId,
      note: note ?? null,
    };
  });

  return SuccessResponse(res, created, 201);
}
