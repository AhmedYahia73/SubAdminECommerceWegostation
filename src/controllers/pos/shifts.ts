import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  cashiers,
  cashierShiftCashiers,
  cashierShifts,
  financialAccounts,
  orderPayments,
  orders,
  pointsOfSale,
  shifts,
} from "../../models/schema";
import { BadRequest, ConflictError, NotFound, UnauthorizedError } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { round2, toDecimalStr, toNum } from "../../services/pos/helpers";

function parseTimeToMinutes(raw: string): number {
  const [h, m] = String(raw).split(":");
  return Number(h || 0) * 60 + Number(m || 0);
}

function nowMinutes(now: Date): number {
  return now.getHours() * 60 + now.getMinutes();
}

function isTimeInWindow(nowMin: number, startMin: number, endMin: number): boolean {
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
async function resolveActiveShiftWindow(
  tx: Request["db"],
  cashierAssignedShiftId: string | null,
  now: Date
) {
  const allActive = await tx
    .select()
    .from(shifts)
    .where(eq(shifts.status, "active"));

  if (allActive.length === 0) return { currentWindow: null, allActive: [] };

  const curMin = nowMinutes(now);

  // Prefer a window whose [start_time, end_time) contains now
  const matching = allActive.find((w) =>
    isTimeInWindow(curMin, parseTimeToMinutes(w.start_time), parseTimeToMinutes(w.end_time))
  );
  if (matching) return { currentWindow: matching, allActive };

  // Fallback to cashier's assigned shift if active
  if (cashierAssignedShiftId) {
    const assigned = allActive.find((w) => w.id === cashierAssignedShiftId);
    if (assigned) return { currentWindow: assigned, allActive };
  }

  return { currentWindow: allActive[0], allActive };
}

function hasNextShiftPassedMaxStart(
  openMainShift: typeof cashierShifts.$inferSelect,
  allActiveWindows: Array<typeof shifts.$inferSelect>,
  now: Date
): typeof shifts.$inferSelect | null {
  if (allActiveWindows.length === 0) return null;
  const curMin = nowMinutes(now);

  // If the open main shift's own window is still active, stay in it (do not roll over on overlapping windows)
  if (openMainShift.shift_id) {
    const ownWindow = allActiveWindows.find((w) => w.id === openMainShift.shift_id);
    if (
      ownWindow &&
      isTimeInWindow(
        curMin,
        parseTimeToMinutes(ownWindow.start_time),
        parseTimeToMinutes(ownWindow.end_time)
      )
    ) {
      return null;
    }
  }

  for (const w of allActiveWindows) {
    if (openMainShift.shift_id && w.id === openMainShift.shift_id) continue;
    const startMin = parseTimeToMinutes(w.start_time);
    const maxStartMin = parseTimeToMinutes(w.max_start_time);
    const endMin = parseTimeToMinutes(w.end_time);

    if (isTimeInWindow(curMin, startMin, endMin)) {
      const passedMax =
        maxStartMin >= startMin
          ? curMin >= maxStartMin
          : curMin >= maxStartMin || curMin < endMin;
      if (passedMax) {
        return w;
      }
    }
  }
  return null;
}

export async function startPosShift(req: Request, res: Response) {
  const db = req.db;
  const cashierCtx = req.cashier!;
  const { pointOfSaleId, startingBalance } = req.body as {
    pointOfSaleId: string;
    startingBalance: number;
  };

  if (cashierCtx.cashierShiftId) {
    throw new ConflictError("Cashier already has an open shift");
  }

  // Also double-check DB for any unclosed sub-shift
  const [existingOpenSub] = await db
    .select({ id: cashierShiftCashiers.id })
    .from(cashierShiftCashiers)
    .innerJoin(cashierShifts, eq(cashierShiftCashiers.cashier_shift_id, cashierShifts.id))
    .where(
      and(
        eq(cashierShiftCashiers.cashier_id, cashierCtx.id),
        isNull(cashierShiftCashiers.left_at),
        isNull(cashierShifts.end_time)
      )
    )
    .limit(1);
  if (existingOpenSub) {
    throw new ConflictError("Cashier already has an open shift");
  }

  const [pos] = await db
    .select()
    .from(pointsOfSale)
    .where(eq(pointsOfSale.id, pointOfSaleId))
    .limit(1);
  if (!pos || pos.status !== "active") {
    throw new BadRequest("Point of sale must be active");
  }

  const now = new Date();
  const startBal = round2(toNum(startingBalance, 0));

  const result = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const { currentWindow, allActive } = await resolveActiveShiftWindow(
      tx,
      cashierCtx.shiftId,
      now
    );

    const [openMain] = await tx
      .select()
      .from(cashierShifts)
      .where(
        and(
          eq(cashierShifts.point_of_sale_id, pointOfSaleId),
          isNull(cashierShifts.end_time)
        )
      )
      .limit(1);

    let targetMainShiftId: string;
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
          .from(cashierShiftCashiers)
          .where(
            and(
              eq(cashierShiftCashiers.cashier_shift_id, openMain.id),
              isNull(cashierShiftCashiers.left_at)
            )
          );
        if (openMembers.length === 0) {
          const allMembers = await tx
            .select()
            .from(cashierShiftCashiers)
            .where(eq(cashierShiftCashiers.cashier_shift_id, openMain.id));
          const sumBal = round2(allMembers.reduce((a, m) => a + toNum(m.balance, 0), 0));
          const sumCol = round2(allMembers.reduce((a, m) => a + toNum(m.cash_collected, 0), 0));
          const sumGap = round2(sumBal - sumCol);
          await tx
            .update(cashierShifts)
            .set({
              end_time: now,
              balance: toDecimalStr(sumBal, 2),
              cash_collected: toDecimalStr(sumCol, 2),
              cash_gap: toDecimalStr(sumGap, 2),
              closed_by: "cashier",
            })
            .where(eq(cashierShifts.id, openMain.id));
        }
      }
    }

    if (shouldOpenNewMain) {
      targetMainShiftId = randomUUID();
      await tx.insert(cashierShifts).values({
        id: targetMainShiftId,
        point_of_sale_id: pos.id,
        point_of_sale_name: pos.name,
        shift_id: windowForNewMain?.id ?? null,
        shift_name: windowForNewMain?.name ?? null,
        start_time: now,
        starting_balance: toDecimalStr(startBal, 2),
        returns_balance: "0.00",
        expenses_balance: "0.00",
      });
    } else {
      targetMainShiftId = openMain!.id;
      await tx
        .update(cashierShifts)
        .set({
          starting_balance: toDecimalStr(
            round2(toNum(openMain!.starting_balance, 0) + startBal),
            2
          ),
        })
        .where(eq(cashierShifts.id, targetMainShiftId));
    }

    // Check if this cashier was previously in this main shift and already left
    const [prevRow] = await tx
      .select()
      .from(cashierShiftCashiers)
      .where(
        and(
          eq(cashierShiftCashiers.cashier_shift_id, targetMainShiftId),
          eq(cashierShiftCashiers.cashier_id, cashierCtx.id)
        )
      )
      .limit(1);

    if (prevRow) {
      await tx
        .update(cashierShiftCashiers)
        .set({
          joined_at: now,
          left_at: null,
          starting_balance: toDecimalStr(
            round2(toNum(prevRow.starting_balance, 0) + startBal),
            2
          ),
          balance: null,
          cash_collected: null,
          cash_gap: null,
        })
        .where(eq(cashierShiftCashiers.id, prevRow.id));
    } else {
      await tx.insert(cashierShiftCashiers).values({
        id: randomUUID(),
        cashier_shift_id: targetMainShiftId,
        cashier_id: cashierCtx.id,
        cashier_name: cashierCtx.name,
        joined_at: now,
        starting_balance: toDecimalStr(startBal, 2),
        cash_sales: "0.00",
        returns_balance: "0.00",
        expenses_balance: "0.00",
      });
    }

    await tx
      .update(cashiers)
      .set({
        current_point_of_sale_id: pos.id,
        current_cashier_shift_id: targetMainShiftId,
      })
      .where(eq(cashiers.id, cashierCtx.id));

    return {
      cashierShiftId: targetMainShiftId,
      pointOfSaleId: pos.id,
      pointOfSaleName: pos.name,
      branchId: pos.branch_id,
      startingBalance: startBal,
      startedAt: now,
      printer: {
        printType: pos.print_type,
        printerHost: pos.printer_host ?? null,
        printerName: pos.printer_name,
        printerIp: pos.printer_ip,
      },
    };
  });

  return SuccessResponse(res, result, 200);
}

/**
 * Ends the logged-in cashier's sub-shift.
 * Requires cashier's password + cashCollected.
 * Returns a closing report strictly gated by cashier.reportAccess (none | partial | full).
 */
export async function endPosShift(req: Request, res: Response) {
  const db = req.db;
  const cashierCtx = req.cashier!;
  const { password, cashCollected } = req.body as {
    password: string;
    cashCollected: number;
  };

  const [cashierRow] = await db
    .select()
    .from(cashiers)
    .where(eq(cashiers.id, cashierCtx.id))
    .limit(1);
  if (!cashierRow) throw new UnauthorizedError("Cashier not found");

  const validPwd = await bcrypt.compare(password, cashierRow.password);
  if (!validPwd) throw new UnauthorizedError("Invalid password");

  const mainShiftId = cashierCtx.cashierShiftId!;
  const counted = round2(toNum(cashCollected, 0));
  const now = new Date();

  const closingData = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const [member] = await tx
      .select()
      .from(cashierShiftCashiers)
      .where(
        and(
          eq(cashierShiftCashiers.cashier_shift_id, mainShiftId),
          eq(cashierShiftCashiers.cashier_id, cashierCtx.id)
        )
      )
      .limit(1);
    if (!member) throw new NotFound("Open sub-shift not found for cashier");

    const startingBalance = toNum(member.starting_balance, 0);
    const cashSales = toNum(member.cash_sales, 0);
    const returnsBalance = toNum(member.returns_balance, 0);
    const expensesBalance = toNum(member.expenses_balance, 0);

    const expectedCashBalance = round2(
      startingBalance + cashSales - returnsBalance - expensesBalance
    );
    const cashGap = round2(expectedCashBalance - counted);

    await tx
      .update(cashierShiftCashiers)
      .set({
        left_at: now,
        balance: toDecimalStr(expectedCashBalance, 2),
        cash_collected: toDecimalStr(counted, 2),
        cash_gap: toDecimalStr(cashGap, 2),
      })
      .where(eq(cashierShiftCashiers.id, member.id));

    await tx
      .update(cashiers)
      .set({
        current_point_of_sale_id: null,
        current_cashier_shift_id: null,
      })
      .where(eq(cashiers.id, cashierCtx.id));

    // Build report data for this cashier's sub-shift
    const paymentAgg = await tx
      .select({
        accountId: orderPayments.financial_account_id,
        total: sql<string>`COALESCE(SUM(${orderPayments.amount}), 0)`,
      })
      .from(orderPayments)
      .where(
        and(
          eq(orderPayments.cashier_shift_id, mainShiftId),
          eq(orderPayments.cashier_id, cashierCtx.id)
        )
      )
      .groupBy(orderPayments.financial_account_id);

    const accIds = paymentAgg.map((p) => p.accountId);
    const accRows =
      accIds.length > 0
        ? await tx
            .select({
              id: financialAccounts.id,
              name: financialAccounts.name,
            })
            .from(financialAccounts)
            .where(inArray(financialAccounts.id, accIds))
        : [];
    const accNameMap = new Map(accRows.map((a) => [a.id, a.name]));

    const accountList = paymentAgg.map((p) => ({
      financialName: accNameMap.get(p.accountId) ?? "Unknown",
      amount: round2(toNum(p.total, 0)),
    }));
    const totalAmount = round2(accountList.reduce((sum, a) => sum + a.amount, 0));

    // For `full` access: compute totalInstallments & totalDue on orders created in this sub-shift
    const [orderAgg] = await tx
      .select({
        totalInstallments: sql<string>`COALESCE(SUM(CASE WHEN ${orders.installment_months} IS NOT NULL THEN (${orders.final_price} + ${orders.interest_amount}) ELSE 0 END), 0)`,
        totalDue: sql<string>`COALESCE(SUM(${orders.due_amount}), 0)`,
      })
      .from(orders)
      .where(
        and(
          eq(orders.type, "pos"),
          eq(orders.cashier_shift_id, mainShiftId),
          eq(orders.cashier_id, cashierCtx.id)
        )
      );

    // Count remaining open sub-shifts in this main shift so UI knows if main shift can be closed now
    const [remainingOpenRow] = await tx
      .select({ cnt: sql<number>`COUNT(*)` })
      .from(cashierShiftCashiers)
      .where(
        and(
          eq(cashierShiftCashiers.cashier_shift_id, mainShiftId),
          isNull(cashierShiftCashiers.left_at)
        )
      );
    const openCashiersCount = Number(remainingOpenRow?.cnt || 0);

    return {
      cashGap,
      totalAmount,
      financialAccounts: accountList,
      totalInstallments: round2(toNum(orderAgg?.totalInstallments, 0)),
      totalDue: round2(toNum(orderAgg?.totalDue, 0)),
      openCashiersCount,
      canCloseMainShift: openCashiersCount === 0,
    };
  });

  if (cashierCtx.reportAccess === "none") {
    return SuccessResponse(
      res,
      {
        cashGap: closingData.cashGap,
        openCashiersCount: closingData.openCashiersCount,
        canCloseMainShift: closingData.canCloseMainShift,
      },
      200
    );
  }
  if (cashierCtx.reportAccess === "partial") {
    return SuccessResponse(
      res,
      {
        cashGap: closingData.cashGap,
        totalAmount: closingData.totalAmount,
        financialAccounts: closingData.financialAccounts,
        openCashiersCount: closingData.openCashiersCount,
        canCloseMainShift: closingData.canCloseMainShift,
      },
      200
    );
  }
  // full
  return SuccessResponse(
    res,
    {
      cashGap: closingData.cashGap,
      totalAmount: closingData.totalAmount,
      totalInstallments: closingData.totalInstallments,
      totalDue: closingData.totalDue,
      financialAccounts: closingData.financialAccounts,
      openCashiersCount: closingData.openCashiersCount,
      canCloseMainShift: closingData.canCloseMainShift,
    },
    200
  );
}

/**
 * Closes the open main shift on a POS.
 * Does NOT require isManager, but returns 409 if ANY cashier still has an open sub-shift in it.
 */
export async function closeMainShift(req: Request, res: Response) {
  const db = req.db;
  const cashierCtx = req.cashier!;
  const targetPosId = (req.body?.pointOfSaleId as string | undefined) || cashierCtx.pointOfSaleId;

  if (!targetPosId) {
    throw new BadRequest("pointOfSaleId is required");
  }

  const result = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const [openMain] = await tx
      .select()
      .from(cashierShifts)
      .where(
        and(
          eq(cashierShifts.point_of_sale_id, targetPosId),
          isNull(cashierShifts.end_time)
        )
      )
      .limit(1);
    if (!openMain) throw new NotFound("No open main shift found for this point of sale");

    const openMembers = await tx
      .select({ id: cashierShiftCashiers.id, cashierName: cashierShiftCashiers.cashier_name })
      .from(cashierShiftCashiers)
      .where(
        and(
          eq(cashierShiftCashiers.cashier_shift_id, openMain.id),
          isNull(cashierShiftCashiers.left_at)
        )
      );

    if (openMembers.length > 0) {
      throw new ConflictError(
        "Cannot close main shift while cashiers still have open sub-shifts"
      );
    }

    const allMembers = await tx
      .select()
      .from(cashierShiftCashiers)
      .where(eq(cashierShiftCashiers.cashier_shift_id, openMain.id));

    const totalStarting = round2(
      allMembers.reduce((s, m) => s + toNum(m.starting_balance, 0), 0)
    );
    const totalReturns = round2(
      allMembers.reduce((s, m) => s + toNum(m.returns_balance, 0), 0)
    );
    const totalExpenses = round2(
      allMembers.reduce((s, m) => s + toNum(m.expenses_balance, 0), 0)
    );
    const totalBalance = round2(allMembers.reduce((s, m) => s + toNum(m.balance, 0), 0));
    const totalCollected = round2(
      allMembers.reduce((s, m) => s + toNum(m.cash_collected, 0), 0)
    );
    const totalGap = round2(totalBalance - totalCollected);
    const now = new Date();

    await tx
      .update(cashierShifts)
      .set({
        end_time: now,
        starting_balance: toDecimalStr(totalStarting, 2),
        returns_balance: toDecimalStr(totalReturns, 2),
        expenses_balance: toDecimalStr(totalExpenses, 2),
        balance: toDecimalStr(totalBalance, 2),
        cash_collected: toDecimalStr(totalCollected, 2),
        cash_gap: toDecimalStr(totalGap, 2),
        closed_by: "cashier",
      })
      .where(eq(cashierShifts.id, openMain.id));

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

  return SuccessResponse(res, result, 200);
}
