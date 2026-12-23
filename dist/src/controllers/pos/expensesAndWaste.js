"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectPosExpenseCategories = selectPosExpenseCategories;
exports.createPosExpense = createPosExpense;
exports.createPosWaste = createPosWaste;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const ledgerService_1 = require("../../services/pos/ledgerService");
const stockService_1 = require("../../services/pos/stockService");
const variantService_1 = require("../../services/pos/variantService");
const movementService_1 = require("../../services/pos/movementService");
async function selectPosExpenseCategories(req, res) {
    const rows = await req.db
        .select({
        id: schema_1.expenseCategories.id,
        name: schema_1.expenseCategories.name,
        nameAr: schema_1.expenseCategories.name_ar,
    })
        .from(schema_1.expenseCategories)
        .where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.status, "active"))
        .orderBy(schema_1.expenseCategories.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function createPosExpense(req, res) {
    const db = req.db;
    const c = req.cashier;
    const { name, nameAr, expenseCategoryId, amount, financialAccountId, note } = req.body;
    const amt = (0, helpers_1.round2)((0, helpers_1.toNum)(amount, 0));
    const created = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const [cat] = await tx
            .select()
            .from(schema_1.expenseCategories)
            .where((0, drizzle_orm_1.eq)(schema_1.expenseCategories.id, expenseCategoryId))
            .limit(1);
        if (!cat || cat.status !== "active") {
            throw new Errors_1.BadRequest("Expense category must be active");
        }
        const [posAcc] = await tx
            .select({ id: schema_1.pointOfSaleFinancialAccounts.id })
            .from(schema_1.pointOfSaleFinancialAccounts)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.point_of_sale_id, c.pointOfSaleId), (0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.financial_account_id, financialAccountId)))
            .limit(1);
        if (!posAcc) {
            throw new Errors_1.BadRequest("financialAccountId must be linked to this point of sale");
        }
        const [acc] = await tx
            .select()
            .from(schema_1.financialAccounts)
            .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, financialAccountId))
            .limit(1);
        if (!acc || acc.status !== "active") {
            throw new Errors_1.BadRequest("Financial account must be active");
        }
        const nextBal = (0, helpers_1.round2)((0, helpers_1.toNum)(acc.balance, 0) - amt);
        if (nextBal < 0)
            throw new Errors_1.ConflictError("Insufficient financial account balance");
        await tx
            .update(schema_1.financialAccounts)
            .set({ balance: (0, helpers_1.toDecimalStr)(nextBal, 2) })
            .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, acc.id));
        const id = (0, crypto_1.randomUUID)();
        await tx.insert(schema_1.expenses).values({
            id,
            name: name.trim(),
            name_ar: nameAr.trim(),
            expense_category_id: expenseCategoryId,
            amount: (0, helpers_1.toDecimalStr)(amt, 2),
            point_of_sale_id: c.pointOfSaleId,
            cashier_shift_id: c.cashierShiftId,
            cashier_id: c.id,
            financial_account_id: financialAccountId,
            note: note ?? null,
        });
        await (0, ledgerService_1.writeLedgerEntry)(tx, {
            transactionType: "expense",
            actionType: "credit",
            amount: amt,
            reference: id,
            sourceType: "expense",
            sourceId: id,
        });
        // Update shift & cashier expenses_balance
        await tx
            .update(schema_1.cashierShiftCashiers)
            .set({
            expenses_balance: (0, drizzle_orm_1.sql) `${schema_1.cashierShiftCashiers.expenses_balance} + ${(0, helpers_1.toDecimalStr)(amt, 2)}`,
        })
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, c.cashierShiftId), (0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, c.id)));
        await tx
            .update(schema_1.cashierShifts)
            .set({
            expenses_balance: (0, drizzle_orm_1.sql) `${schema_1.cashierShifts.expenses_balance} + ${(0, helpers_1.toDecimalStr)(amt, 2)}`,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.cashierShifts.id, c.cashierShiftId));
        const [row] = await tx.select().from(schema_1.expenses).where((0, drizzle_orm_1.eq)(schema_1.expenses.id, id)).limit(1);
        return {
            id: row.id,
            name: row.name,
            nameAr: row.name_ar,
            expenseCategoryId: row.expense_category_id,
            expenseCategoryName: cat.name,
            expenseCategoryNameAr: cat.name_ar,
            amount: (0, helpers_1.toNum)(row.amount, 0),
            pointOfSaleId: row.point_of_sale_id,
            cashierShiftId: row.cashier_shift_id,
            cashierId: row.cashier_id,
            financialAccountId: row.financial_account_id,
            note: row.note ?? null,
            createdAt: row.createdAt,
        };
    });
    return (0, response_1.SuccessResponse)(res, created, 201);
}
/**
 * Requires `isManager: true` (enforced via requirePosManager middleware).
 */
async function createPosWaste(req, res) {
    const db = req.db;
    const branchId = req.cashier.branchId;
    const { productId, productValueId, quantity, serials, note } = req.body;
    const qty = (0, helpers_1.toNum)(quantity, 0);
    const serialList = Array.isArray(serials) ? serials : [];
    const created = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const [prod] = await tx
            .select()
            .from(schema_1.products)
            .where((0, drizzle_orm_1.eq)(schema_1.products.id, productId))
            .limit(1);
        if (!prod)
            throw new Errors_1.BadRequest("Product not found");
        const normalizedVariantId = await (0, variantService_1.validateProductVariantSelection)(tx, productId, productValueId ?? null);
        (0, stockService_1.validateSerialList)(Boolean(prod.has_serial), qty, serialList);
        const loc = { branchId, warehouseId: null };
        const stockRow = await (0, stockService_1.getStockRow)(tx, loc, productId, normalizedVariantId);
        const avgCost = stockRow?.average_cost ? (0, helpers_1.toNum)(stockRow.average_cost, 0) : 0;
        if (Boolean(prod.has_serial)) {
            await (0, stockService_1.removeSerialsFromLocation)(tx, loc, productId, normalizedVariantId, serialList);
        }
        await (0, stockService_1.adjustLocationStock)(tx, loc, productId, normalizedVariantId, -qty);
        const id = (0, crypto_1.randomUUID)();
        await tx.insert(schema_1.wastedProducts).values({
            id,
            product_id: productId,
            product_value_id: normalizedVariantId,
            quantity: (0, helpers_1.toDecimalStr)(qty, 3),
            serials: serialList,
            branch_id: branchId,
            warehouse_id: null,
            note: note ?? null,
            stocking_id: null,
        });
        const totalVal = (0, helpers_1.round2)(qty * avgCost);
        await (0, ledgerService_1.writeLedgerEntry)(tx, {
            transactionType: "waste",
            actionType: "credit",
            amount: totalVal,
            reference: id,
            productId,
            sourceType: "waste",
            sourceId: id,
        });
        await (0, movementService_1.writeStockMovement)(tx, {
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
    return (0, response_1.SuccessResponse)(res, created, 201);
}
