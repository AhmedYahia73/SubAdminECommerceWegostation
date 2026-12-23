"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listExpenses = listExpenses;
exports.getExpenseById = getExpenseById;
exports.createExpense = createExpense;
exports.updateExpense = updateExpense;
exports.deleteExpense = deleteExpense;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const ledgerService_1 = require("../../services/pos/ledgerService");
async function formatExpense(db, row) {
    const [cat] = await db
        .select({ name: schema_1.expenseCategories.name, nameAr: schema_1.expenseCategories.name_ar })
        .from(schema_1.expenseCategories)
        .where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.id, row.expense_category_id))
        .limit(1);
    return {
        id: row.id,
        name: row.name,
        nameAr: row.name_ar,
        expenseCategoryId: row.expense_category_id,
        expenseCategoryName: cat?.name ?? null,
        expenseCategoryNameAr: cat?.nameAr ?? null,
        amount: (0, helpers_1.toNum)(row.amount, 0),
        pointOfSaleId: row.point_of_sale_id,
        cashierShiftId: row.cashier_shift_id,
        cashierId: row.cashier_id,
        financialAccountId: row.financial_account_id,
        note: row.note ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function validateExpenseRelations(db, data) {
    const [cat] = await db
        .select()
        .from(schema_1.expenseCategories)
        .where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.id, data.expenseCategoryId))
        .limit(1);
    if (!cat || cat.status !== "active")
        throw new Errors_1.BadRequest("Expense category must be active");
    const [cs] = await db
        .select()
        .from(schema_1.cashierShifts)
        .where((0, drizzle_orm_1.eq)(schema_1.cashierShifts.id, data.cashierShiftId))
        .limit(1);
    if (!cs || cs.point_of_sale_id !== data.pointOfSaleId) {
        throw new Errors_1.BadRequest("cashierShiftId must belong to pointOfSaleId");
    }
    const [member] = await db
        .select({ id: schema_1.cashierShiftCashiers.id })
        .from(schema_1.cashierShiftCashiers)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, data.cashierShiftId), (0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, data.cashierId)))
        .limit(1);
    if (!member)
        throw new Errors_1.BadRequest("cashierId must be a cashier on that worked shift");
    const [posAcc] = await db
        .select({ id: schema_1.pointOfSaleFinancialAccounts.id })
        .from(schema_1.pointOfSaleFinancialAccounts)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.point_of_sale_id, data.pointOfSaleId), (0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.financial_account_id, data.financialAccountId)))
        .limit(1);
    if (!posAcc) {
        throw new Errors_1.BadRequest("financialAccountId must be linked to that point of sale");
    }
    const [acc] = await db
        .select()
        .from(schema_1.financialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, data.financialAccountId))
        .limit(1);
    if (!acc || acc.status !== "active") {
        throw new Errors_1.BadRequest("Financial account must be active");
    }
    return acc;
}
async function listExpenses(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const { start, end } = (0, helpers_1.parseDateRange)(req.query.dateFrom, req.query.dateTo);
    const conditions = [];
    if (search) {
        conditions.push((0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.expenses.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.expenses.name_ar, `%${search}%`)));
    }
    if (req.query.pointOfSaleId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.expenses.point_of_sale_id, String(req.query.pointOfSaleId)));
    if (req.query.cashierId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.expenses.cashier_id, String(req.query.cashierId)));
    if (req.query.cashierShiftId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.expenses.cashier_shift_id, String(req.query.cashierShiftId)));
    if (req.query.expenseCategoryId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.expenses.expense_category_id, String(req.query.expenseCategoryId)));
    if (req.query.financialAccountId)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.expenses.financial_account_id, String(req.query.financialAccountId)));
    if (start)
        conditions.push((0, drizzle_orm_1.gte)(schema_1.expenses.createdAt, start));
    if (end)
        conditions.push((0, drizzle_orm_1.lte)(schema_1.expenses.createdAt, end));
    const whereClause = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.expenses)
        .where(whereClause);
    const rows = await db
        .select()
        .from(schema_1.expenses)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.expenses.createdAt))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map((r) => formatExpense(db, r)));
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total: Number(countRow?.total || 0) }, 200);
}
async function getExpenseById(req, res) {
    const [row] = await req.db
        .select()
        .from(schema_1.expenses)
        .where((0, drizzle_orm_1.eq)(schema_1.expenses.id, req.params.id))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Expense not found");
    return (0, response_1.SuccessResponse)(res, await formatExpense(req.db, row), 200);
}
async function syncShiftExpenseTotals(tx, cashierShiftId, cashierId) {
    const [memberSum] = await tx
        .select({ total: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.expenses.amount}), 0)` })
        .from(schema_1.expenses)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.expenses.cashier_shift_id, cashierShiftId), (0, drizzle_orm_1.eq)(schema_1.expenses.cashier_id, cashierId)));
    const [shiftSum] = await tx
        .select({ total: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.expenses.amount}), 0)` })
        .from(schema_1.expenses)
        .where((0, drizzle_orm_1.eq)(schema_1.expenses.cashier_shift_id, cashierShiftId));
    await tx
        .update(schema_1.cashierShiftCashiers)
        .set({ expenses_balance: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)((0, helpers_1.toNum)(memberSum?.total, 0)), 2) })
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, cashierShiftId), (0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, cashierId)));
    await tx
        .update(schema_1.cashierShifts)
        .set({ expenses_balance: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)((0, helpers_1.toNum)(shiftSum?.total, 0)), 2) })
        .where((0, drizzle_orm_1.eq)(schema_1.cashierShifts.id, cashierShiftId));
}
async function createExpense(req, res) {
    const db = req.db;
    const created = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const acc = await validateExpenseRelations(tx, req.body);
        const amount = (0, helpers_1.round2)((0, helpers_1.toNum)(req.body.amount, 0));
        const nextBalance = (0, helpers_1.round2)((0, helpers_1.toNum)(acc.balance, 0) - amount);
        if (nextBalance < 0)
            throw new Errors_1.ConflictError("Insufficient financial account balance");
        const id = (0, crypto_1.randomUUID)();
        await tx
            .update(schema_1.financialAccounts)
            .set({ balance: (0, helpers_1.toDecimalStr)(nextBalance, 2) })
            .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, acc.id));
        await tx.insert(schema_1.expenses).values({
            id,
            name: req.body.name,
            name_ar: req.body.nameAr,
            expense_category_id: req.body.expenseCategoryId,
            amount: (0, helpers_1.toDecimalStr)(amount, 2),
            point_of_sale_id: req.body.pointOfSaleId,
            cashier_shift_id: req.body.cashierShiftId,
            cashier_id: req.body.cashierId,
            financial_account_id: req.body.financialAccountId,
            note: req.body.note ?? null,
        });
        await (0, ledgerService_1.writeLedgerEntry)(tx, {
            transactionType: "expense",
            actionType: "credit",
            amount,
            reference: id,
            sourceType: "expense",
            sourceId: id,
        });
        await syncShiftExpenseTotals(tx, req.body.cashierShiftId, req.body.cashierId);
        const [row] = await tx.select().from(schema_1.expenses).where((0, drizzle_orm_1.eq)(schema_1.expenses.id, id)).limit(1);
        return row;
    });
    return (0, response_1.SuccessResponse)(res, await formatExpense(db, created), 201);
}
async function updateExpense(req, res) {
    const db = req.db;
    const { id } = req.params;
    const updated = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const [existing] = await tx.select().from(schema_1.expenses).where((0, drizzle_orm_1.eq)(schema_1.expenses.id, id)).limit(1);
        if (!existing)
            throw new Errors_1.NotFound("Expense not found");
        const nextData = {
            expenseCategoryId: req.body.expenseCategoryId ?? existing.expense_category_id,
            pointOfSaleId: req.body.pointOfSaleId ?? existing.point_of_sale_id,
            cashierShiftId: req.body.cashierShiftId ?? existing.cashier_shift_id,
            cashierId: req.body.cashierId ?? existing.cashier_id,
            financialAccountId: req.body.financialAccountId ?? existing.financial_account_id,
        };
        await validateExpenseRelations(tx, nextData);
        const oldAmt = (0, helpers_1.toNum)(existing.amount, 0);
        const newAmt = req.body.amount !== undefined ? (0, helpers_1.round2)((0, helpers_1.toNum)(req.body.amount, 0)) : oldAmt;
        // Restore old account balance first
        const [oldAcc] = await tx
            .select()
            .from(schema_1.financialAccounts)
            .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, existing.financial_account_id))
            .limit(1);
        const restoredOld = (0, helpers_1.round2)((0, helpers_1.toNum)(oldAcc.balance, 0) + oldAmt);
        if (existing.financial_account_id === nextData.financialAccountId) {
            const net = (0, helpers_1.round2)(restoredOld - newAmt);
            if (net < 0)
                throw new Errors_1.ConflictError("Insufficient financial account balance");
            await tx
                .update(schema_1.financialAccounts)
                .set({ balance: (0, helpers_1.toDecimalStr)(net, 2) })
                .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, oldAcc.id));
        }
        else {
            const [newAcc] = await tx
                .select()
                .from(schema_1.financialAccounts)
                .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, nextData.financialAccountId))
                .limit(1);
            const nextNewBal = (0, helpers_1.round2)((0, helpers_1.toNum)(newAcc.balance, 0) - newAmt);
            if (nextNewBal < 0)
                throw new Errors_1.ConflictError("Insufficient financial account balance");
            await tx
                .update(schema_1.financialAccounts)
                .set({ balance: (0, helpers_1.toDecimalStr)(restoredOld, 2) })
                .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, oldAcc.id));
            await tx
                .update(schema_1.financialAccounts)
                .set({ balance: (0, helpers_1.toDecimalStr)(nextNewBal, 2) })
                .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, newAcc.id));
        }
        await tx
            .update(schema_1.expenses)
            .set({
            name: req.body.name ?? existing.name,
            name_ar: req.body.nameAr ?? existing.name_ar,
            expense_category_id: nextData.expenseCategoryId,
            amount: (0, helpers_1.toDecimalStr)(newAmt, 2),
            point_of_sale_id: nextData.pointOfSaleId,
            cashier_shift_id: nextData.cashierShiftId,
            cashier_id: nextData.cashierId,
            financial_account_id: nextData.financialAccountId,
            note: req.body.note !== undefined ? req.body.note : existing.note,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.expenses.id, id));
        await (0, ledgerService_1.deleteLedgerEntriesBySource)(tx, "expense", id);
        await (0, ledgerService_1.writeLedgerEntry)(tx, {
            transactionType: "expense",
            actionType: "credit",
            amount: newAmt,
            reference: id,
            sourceType: "expense",
            sourceId: id,
        });
        await syncShiftExpenseTotals(tx, existing.cashier_shift_id, existing.cashier_id);
        if (nextData.cashierShiftId !== existing.cashier_shift_id ||
            nextData.cashierId !== existing.cashier_id) {
            await syncShiftExpenseTotals(tx, nextData.cashierShiftId, nextData.cashierId);
        }
        const [row] = await tx.select().from(schema_1.expenses).where((0, drizzle_orm_1.eq)(schema_1.expenses.id, id)).limit(1);
        return row;
    });
    return (0, response_1.SuccessResponse)(res, await formatExpense(db, updated), 200);
}
async function deleteExpense(req, res) {
    const db = req.db;
    const { id } = req.params;
    await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const [existing] = await tx.select().from(schema_1.expenses).where((0, drizzle_orm_1.eq)(schema_1.expenses.id, id)).limit(1);
        if (!existing)
            throw new Errors_1.NotFound("Expense not found");
        const [acc] = await tx
            .select()
            .from(schema_1.financialAccounts)
            .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, existing.financial_account_id))
            .limit(1);
        if (acc) {
            await tx
                .update(schema_1.financialAccounts)
                .set({ balance: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)((0, helpers_1.toNum)(acc.balance, 0) + (0, helpers_1.toNum)(existing.amount, 0)), 2) })
                .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, acc.id));
        }
        await (0, ledgerService_1.deleteLedgerEntriesBySource)(tx, "expense", id);
        await tx.delete(schema_1.expenses).where((0, drizzle_orm_1.eq)(schema_1.expenses.id, id));
        await syncShiftExpenseTotals(tx, existing.cashier_shift_id, existing.cashier_id);
    });
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
