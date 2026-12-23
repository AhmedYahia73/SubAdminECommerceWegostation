"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startPosShift = startPosShift;
exports.endPosShift = endPosShift;
exports.closeMainShift = closeMainShift;
const bcrypt_1 = __importDefault(require("bcrypt"));
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
function parseTimeToMinutes(raw) {
    const [h, m] = String(raw).split(":");
    return Number(h || 0) * 60 + Number(m || 0);
}
function nowMinutes(now) {
    return now.getHours() * 60 + now.getMinutes();
}
function isTimeInWindow(nowMin, startMin, endMin) {
    if (endMin > startMin) {
        return nowMin >= startMin && nowMin < endMin;
    }
    // Overnight shift (e.g. 22:00 -> 06:00)
    return nowMin >= startMin || nowMin < endMin;
}
/**
 * Resolves which active shift window applies right now, and whether the current
 * open main shift has been superseded by a subsequent shift whose `max_start_time` passed.
 */
async function resolveActiveShiftWindow(tx, cashierAssignedShiftId, now) {
    const allActive = await tx
        .select()
        .from(schema_1.shifts)
        .where((0, drizzle_orm_1.eq)(schema_1.shifts.status, "active"));
    if (allActive.length === 0)
        return { currentWindow: null, allActive: [] };
    const curMin = nowMinutes(now);
    // Prefer a window whose [start_time, end_time) contains now
    const matching = allActive.find((w) => isTimeInWindow(curMin, parseTimeToMinutes(w.start_time), parseTimeToMinutes(w.end_time)));
    if (matching)
        return { currentWindow: matching, allActive };
    // Fallback to cashier's assigned shift if active
    if (cashierAssignedShiftId) {
        const assigned = allActive.find((w) => w.id === cashierAssignedShiftId);
        if (assigned)
            return { currentWindow: assigned, allActive };
    }
    return { currentWindow: allActive[0], allActive };
}
function hasNextShiftPassedMaxStart(openMainShift, allActiveWindows, now) {
    if (allActiveWindows.length === 0)
        return null;
    const curMin = nowMinutes(now);
    for (const w of allActiveWindows) {
        if (openMainShift.shift_id && w.id === openMainShift.shift_id)
            continue;
        const startMin = parseTimeToMinutes(w.start_time);
        const maxStartMin = parseTimeToMinutes(w.max_start_time);
        const endMin = parseTimeToMinutes(w.end_time);
        if (isTimeInWindow(curMin, startMin, endMin)) {
            // Check if we passed max_start_time for this next shift window
            const passedMax = maxStartMin >= startMin
                ? curMin >= maxStartMin
                : curMin >= maxStartMin || curMin < endMin;
            if (passedMax) {
                return w;
            }
        }
    }
    return null;
}
async function startPosShift(req, res) {
    const db = req.db;
    const cashierCtx = req.cashier;
    const { pointOfSaleId, startingBalance } = req.body;
    if (cashierCtx.cashierShiftId) {
        throw new Errors_1.ConflictError("Cashier already has an open shift");
    }
    // Also double-check DB for any unclosed sub-shift
    const [existingOpenSub] = await db
        .select({ id: schema_1.cashierShiftCashiers.id })
        .from(schema_1.cashierShiftCashiers)
        .innerJoin(schema_1.cashierShifts, (0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, schema_1.cashierShifts.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, cashierCtx.id), (0, drizzle_orm_1.isNull)(schema_1.cashierShiftCashiers.left_at), (0, drizzle_orm_1.isNull)(schema_1.cashierShifts.end_time)))
        .limit(1);
    if (existingOpenSub) {
        throw new Errors_1.ConflictError("Cashier already has an open shift");
    }
    const [pos] = await db
        .select()
        .from(schema_1.pointsOfSale)
        .where((0, drizzle_orm_1.eq)(schema_1.pointsOfSale.id, pointOfSaleId))
        .limit(1);
    if (!pos || pos.status !== "active") {
        throw new Errors_1.BadRequest("Point of sale must be active");
    }
    const now = new Date();
    const startBal = (0, helpers_1.round2)((0, helpers_1.toNum)(startingBalance, 0));
    const result = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const { currentWindow, allActive } = await resolveActiveShiftWindow(tx, cashierCtx.shiftId, now);
        const [openMain] = await tx
            .select()
            .from(schema_1.cashierShifts)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShifts.point_of_sale_id, pointOfSaleId), (0, drizzle_orm_1.isNull)(schema_1.cashierShifts.end_time)))
            .limit(1);
        let targetMainShiftId;
        let shouldOpenNewMain = !openMain;
        let windowForNewMain = currentWindow;
        if (openMain) {
            const nextPassed = hasNextShiftPassedMaxStart(openMain, allActive, now);
            if (nextPassed) {
                shouldOpenNewMain = true;
                windowForNewMain = nextPassed;
                // If no cashiers remain open in the superseded main shift, close it cleanly
                const openMembers = await tx
                    .select()
                    .from(schema_1.cashierShiftCashiers)
                    .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, openMain.id), (0, drizzle_orm_1.isNull)(schema_1.cashierShiftCashiers.left_at)));
                if (openMembers.length === 0) {
                    const allMembers = await tx
                        .select()
                        .from(schema_1.cashierShiftCashiers)
                        .where((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, openMain.id));
                    const sumBal = (0, helpers_1.round2)(allMembers.reduce((a, m) => a + (0, helpers_1.toNum)(m.balance, 0), 0));
                    const sumCol = (0, helpers_1.round2)(allMembers.reduce((a, m) => a + (0, helpers_1.toNum)(m.cash_collected, 0), 0));
                    const sumGap = (0, helpers_1.round2)(sumBal - sumCol);
                    await tx
                        .update(schema_1.cashierShifts)
                        .set({
                        end_time: now,
                        balance: (0, helpers_1.toDecimalStr)(sumBal, 2),
                        cash_collected: (0, helpers_1.toDecimalStr)(sumCol, 2),
                        cash_gap: (0, helpers_1.toDecimalStr)(sumGap, 2),
                        closed_by: "cashier",
                    })
                        .where((0, drizzle_orm_1.eq)(schema_1.cashierShifts.id, openMain.id));
                }
            }
        }
        if (shouldOpenNewMain) {
            targetMainShiftId = (0, crypto_1.randomUUID)();
            await tx.insert(schema_1.cashierShifts).values({
                id: targetMainShiftId,
                point_of_sale_id: pos.id,
                point_of_sale_name: pos.name,
                shift_id: windowForNewMain?.id ?? null,
                shift_name: windowForNewMain?.name ?? null,
                start_time: now,
                starting_balance: (0, helpers_1.toDecimalStr)(startBal, 2),
                returns_balance: "0.00",
                expenses_balance: "0.00",
            });
        }
        else {
            targetMainShiftId = openMain.id;
            await tx
                .update(schema_1.cashierShifts)
                .set({
                starting_balance: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)((0, helpers_1.toNum)(openMain.starting_balance, 0) + startBal), 2),
            })
                .where((0, drizzle_orm_1.eq)(schema_1.cashierShifts.id, targetMainShiftId));
        }
        // Check if this cashier was previously in this main shift and already left
        const [prevRow] = await tx
            .select()
            .from(schema_1.cashierShiftCashiers)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, targetMainShiftId), (0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, cashierCtx.id)))
            .limit(1);
        if (prevRow) {
            await tx
                .update(schema_1.cashierShiftCashiers)
                .set({
                joined_at: now,
                left_at: null,
                starting_balance: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)((0, helpers_1.toNum)(prevRow.starting_balance, 0) + startBal), 2),
                balance: null,
                cash_collected: null,
                cash_gap: null,
            })
                .where((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.id, prevRow.id));
        }
        else {
            await tx.insert(schema_1.cashierShiftCashiers).values({
                id: (0, crypto_1.randomUUID)(),
                cashier_shift_id: targetMainShiftId,
                cashier_id: cashierCtx.id,
                cashier_name: cashierCtx.name,
                joined_at: now,
                starting_balance: (0, helpers_1.toDecimalStr)(startBal, 2),
                cash_sales: "0.00",
                returns_balance: "0.00",
                expenses_balance: "0.00",
            });
        }
        await tx
            .update(schema_1.cashiers)
            .set({
            current_point_of_sale_id: pos.id,
            current_cashier_shift_id: targetMainShiftId,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, cashierCtx.id));
        return {
            cashierShiftId: targetMainShiftId,
            pointOfSaleId: pos.id,
            pointOfSaleName: pos.name,
            branchId: pos.branch_id,
            startingBalance: startBal,
            startedAt: now,
        };
    });
    return (0, response_1.SuccessResponse)(res, result, 200);
}
/**
 * Ends the logged-in cashier's sub-shift.
 * Requires cashier's password + cashCollected.
 * Returns a closing report strictly gated by cashier.reportAccess (none | partial | full).
 */
async function endPosShift(req, res) {
    const db = req.db;
    const cashierCtx = req.cashier;
    const { password, cashCollected } = req.body;
    const [cashierRow] = await db
        .select()
        .from(schema_1.cashiers)
        .where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, cashierCtx.id))
        .limit(1);
    if (!cashierRow)
        throw new Errors_1.UnauthorizedError("Cashier not found");
    const validPwd = await bcrypt_1.default.compare(password, cashierRow.password);
    if (!validPwd)
        throw new Errors_1.UnauthorizedError("Invalid password");
    const mainShiftId = cashierCtx.cashierShiftId;
    const counted = (0, helpers_1.round2)((0, helpers_1.toNum)(cashCollected, 0));
    const now = new Date();
    const closingData = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const [member] = await tx
            .select()
            .from(schema_1.cashierShiftCashiers)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, mainShiftId), (0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, cashierCtx.id)))
            .limit(1);
        if (!member)
            throw new Errors_1.NotFound("Open sub-shift not found for cashier");
        const startingBalance = (0, helpers_1.toNum)(member.starting_balance, 0);
        const cashSales = (0, helpers_1.toNum)(member.cash_sales, 0);
        const returnsBalance = (0, helpers_1.toNum)(member.returns_balance, 0);
        const expensesBalance = (0, helpers_1.toNum)(member.expenses_balance, 0);
        const expectedCashBalance = (0, helpers_1.round2)(startingBalance + cashSales - returnsBalance - expensesBalance);
        const cashGap = (0, helpers_1.round2)(expectedCashBalance - counted);
        await tx
            .update(schema_1.cashierShiftCashiers)
            .set({
            left_at: now,
            balance: (0, helpers_1.toDecimalStr)(expectedCashBalance, 2),
            cash_collected: (0, helpers_1.toDecimalStr)(counted, 2),
            cash_gap: (0, helpers_1.toDecimalStr)(cashGap, 2),
        })
            .where((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.id, member.id));
        await tx
            .update(schema_1.cashiers)
            .set({
            current_point_of_sale_id: null,
            current_cashier_shift_id: null,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.cashiers.id, cashierCtx.id));
        // Build report data for this cashier's sub-shift
        const paymentAgg = await tx
            .select({
            accountId: schema_1.orderPayments.financial_account_id,
            total: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orderPayments.amount}), 0)`,
        })
            .from(schema_1.orderPayments)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orderPayments.cashier_shift_id, mainShiftId), (0, drizzle_orm_1.eq)(schema_1.orderPayments.cashier_id, cashierCtx.id)))
            .groupBy(schema_1.orderPayments.financial_account_id);
        const accIds = paymentAgg.map((p) => p.accountId);
        const accRows = accIds.length > 0
            ? await tx
                .select({
                id: schema_1.financialAccounts.id,
                name: schema_1.financialAccounts.name,
            })
                .from(schema_1.financialAccounts)
                .where((0, drizzle_orm_1.inArray)(schema_1.financialAccounts.id, accIds))
            : [];
        const accNameMap = new Map(accRows.map((a) => [a.id, a.name]));
        const accountList = paymentAgg.map((p) => ({
            financialName: accNameMap.get(p.accountId) ?? "Unknown",
            amount: (0, helpers_1.round2)((0, helpers_1.toNum)(p.total, 0)),
        }));
        const totalAmount = (0, helpers_1.round2)(accountList.reduce((sum, a) => sum + a.amount, 0));
        // For `full` access: compute totalInstallments & totalDue on orders created in this sub-shift
        const [orderAgg] = await tx
            .select({
            totalInstallments: (0, drizzle_orm_1.sql) `COALESCE(SUM(CASE WHEN ${schema_1.orders.installment_months} IS NOT NULL THEN (${schema_1.orders.final_price} + ${schema_1.orders.interest_amount}) ELSE 0 END), 0)`,
            totalDue: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.orders.due_amount}), 0)`,
        })
            .from(schema_1.orders)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.type, "pos"), (0, drizzle_orm_1.eq)(schema_1.orders.cashier_shift_id, mainShiftId), (0, drizzle_orm_1.eq)(schema_1.orders.cashier_id, cashierCtx.id)));
        return {
            cashGap,
            totalAmount,
            financialAccounts: accountList,
            totalInstallments: (0, helpers_1.round2)((0, helpers_1.toNum)(orderAgg?.totalInstallments, 0)),
            totalDue: (0, helpers_1.round2)((0, helpers_1.toNum)(orderAgg?.totalDue, 0)),
        };
    });
    if (cashierCtx.reportAccess === "none") {
        return (0, response_1.SuccessResponse)(res, { cashGap: closingData.cashGap }, 200);
    }
    if (cashierCtx.reportAccess === "partial") {
        return (0, response_1.SuccessResponse)(res, {
            cashGap: closingData.cashGap,
            totalAmount: closingData.totalAmount,
            financialAccounts: closingData.financialAccounts,
        }, 200);
    }
    // full
    return (0, response_1.SuccessResponse)(res, {
        cashGap: closingData.cashGap,
        totalAmount: closingData.totalAmount,
        totalInstallments: closingData.totalInstallments,
        totalDue: closingData.totalDue,
        financialAccounts: closingData.financialAccounts,
    }, 200);
}
/**
 * Closes the open main shift on a POS.
 * Does NOT require isManager, but returns 409 if ANY cashier still has an open sub-shift in it.
 */
async function closeMainShift(req, res) {
    const db = req.db;
    const cashierCtx = req.cashier;
    const targetPosId = req.body?.pointOfSaleId || cashierCtx.pointOfSaleId;
    if (!targetPosId) {
        throw new Errors_1.BadRequest("pointOfSaleId is required");
    }
    const result = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const [openMain] = await tx
            .select()
            .from(schema_1.cashierShifts)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShifts.point_of_sale_id, targetPosId), (0, drizzle_orm_1.isNull)(schema_1.cashierShifts.end_time)))
            .limit(1);
        if (!openMain)
            throw new Errors_1.NotFound("No open main shift found for this point of sale");
        const openMembers = await tx
            .select({ id: schema_1.cashierShiftCashiers.id, cashierName: schema_1.cashierShiftCashiers.cashier_name })
            .from(schema_1.cashierShiftCashiers)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, openMain.id), (0, drizzle_orm_1.isNull)(schema_1.cashierShiftCashiers.left_at)));
        if (openMembers.length > 0) {
            throw new Errors_1.ConflictError("Cannot close main shift while cashiers still have open sub-shifts");
        }
        const allMembers = await tx
            .select()
            .from(schema_1.cashierShiftCashiers)
            .where((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, openMain.id));
        const totalStarting = (0, helpers_1.round2)(allMembers.reduce((s, m) => s + (0, helpers_1.toNum)(m.starting_balance, 0), 0));
        const totalReturns = (0, helpers_1.round2)(allMembers.reduce((s, m) => s + (0, helpers_1.toNum)(m.returns_balance, 0), 0));
        const totalExpenses = (0, helpers_1.round2)(allMembers.reduce((s, m) => s + (0, helpers_1.toNum)(m.expenses_balance, 0), 0));
        const totalBalance = (0, helpers_1.round2)(allMembers.reduce((s, m) => s + (0, helpers_1.toNum)(m.balance, 0), 0));
        const totalCollected = (0, helpers_1.round2)(allMembers.reduce((s, m) => s + (0, helpers_1.toNum)(m.cash_collected, 0), 0));
        const totalGap = (0, helpers_1.round2)(totalBalance - totalCollected);
        const now = new Date();
        await tx
            .update(schema_1.cashierShifts)
            .set({
            end_time: now,
            starting_balance: (0, helpers_1.toDecimalStr)(totalStarting, 2),
            returns_balance: (0, helpers_1.toDecimalStr)(totalReturns, 2),
            expenses_balance: (0, helpers_1.toDecimalStr)(totalExpenses, 2),
            balance: (0, helpers_1.toDecimalStr)(totalBalance, 2),
            cash_collected: (0, helpers_1.toDecimalStr)(totalCollected, 2),
            cash_gap: (0, helpers_1.toDecimalStr)(totalGap, 2),
            closed_by: "cashier",
        })
            .where((0, drizzle_orm_1.eq)(schema_1.cashierShifts.id, openMain.id));
        return {
            id: openMain.id,
            pointOfSaleId: openMain.point_of_sale_id,
            pointOfSaleName: openMain.point_of_sale_name,
            startTime: openMain.start_time,
            endTime: now,
            startingBalance: totalStarting,
            returnsBalance: totalReturns,
            expensesBalance: totalExpenses,
            balance: totalBalance,
            cashCollected: totalCollected,
            cashGap: totalGap,
            closedBy: "cashier",
        };
    });
    return (0, response_1.SuccessResponse)(res, result, 200);
}
