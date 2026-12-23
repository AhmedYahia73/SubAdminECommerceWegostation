import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  cashierShiftCashiers,
  cashierShifts,
  financialAccounts,
  orderInstallments,
  orderItems,
  orders,
  pointOfSaleFinancialAccounts,
  posReturnLines,
  posReturns,
  products,
} from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import {
  extractLocalizedName,
  round2,
  toDecimalStr,
  toNum,
} from "../../services/pos/helpers";
import { resolveVariantsByProductIds } from "../../services/pos/variantService";
import {
  addSerialsToLocation,
  adjustLocationStock,
  validateSerialList,
} from "../../services/pos/stockService";
import { writeLedgerEntry } from "../../services/pos/ledgerService";
import { writeStockMovement } from "../../services/pos/movementService";

export async function getReturnableOrder(req: Request, res: Response) {
  const db = req.db;
  const { order_number } = req.params;

  const [ord] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.order_number, order_number), eq(orders.type, "pos")))
    .limit(1);
  if (!ord) throw new NotFound("POS order not found");

  const items = await db.select().from(orderItems).where(eq(orderItems.order_id, ord.id));
  const itemIds = items.map((i) => i.id);

  const prevReturned =
    itemIds.length > 0
      ? await db
          .select({
            orderItemId: posReturnLines.order_item_id,
            returnedQty: sql<string>`COALESCE(SUM(${posReturnLines.quantity}), 0)`,
          })
          .from(posReturnLines)
          .where(inArray(posReturnLines.order_item_id, itemIds))
          .groupBy(posReturnLines.order_item_id)
      : [];

  const retMap = new Map(prevReturned.map((r) => [r.orderItemId, toNum(r.returnedQty, 0)]));
  const prodIds = Array.from(new Set(items.map((i) => i.product_id).filter(Boolean) as string[]));
  const [{ byVariantId }, prodRows] = await Promise.all([
    resolveVariantsByProductIds(db, prodIds),
    prodIds.length > 0
      ? db
          .select({ id: products.id, name: products.name, has_serial: products.has_serial })
          .from(products)
          .where(inArray(products.id, prodIds))
      : Promise.resolve([]),
  ]);
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));

  return SuccessResponse(
    res,
    {
      id: ord.id,
      order_number: ord.order_number,
      final_price: toNum(ord.final_price, 0),
      paidAmount: toNum(ord.paid_amount, 0),
      dueAmount: toNum(ord.due_amount, 0),
      paymentStatus: ord.payment_status,
      products: items.map((i) => {
        const retQty = retMap.get(i.id) ?? 0;
        const returnable = Math.max(0, round2(i.quantity - retQty));
        const p = i.product_id ? prodMap.get(i.product_id) : null;
        return {
          id: i.id,
          productId: i.product_id,
          name: p ? extractLocalizedName(p.name).name : "",
          hasSerial: p ? Boolean(p.has_serial) : false,
          quantity: i.quantity,
          returnedQuantity: retQty,
          returnableQuantity: returnable,
          final_price: toNum(i.final_price, 0),
          productValueId: i.product_value_id ?? null,
          attributes: i.product_value_id ? (byVariantId.get(i.product_value_id)?.attributes ?? []) : [],
          serials: [],
        };
      }),
    },
    200
  );
}

/**
 * Requires `isManager: true` (enforced via requirePosManager middleware).
 * Applies due-first refund protection: reduces order dueAmount first, and only refunds
 * from financialAccountId the excess capped at actually paidAmount.
 */
export async function createPosReturn(req: Request, res: Response) {
  const db = req.db;
  const c = req.cashier!;
  const { order_number, financialAccountId, lines } = req.body as {
    order_number: string;
    financialAccountId: string;
    lines: Array<{ orderProductId: string; quantity: number; serials?: string[] }>;
  };

  const result = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];

    const [ord] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.order_number, order_number), eq(orders.type, "pos")))
      .limit(1);
    if (!ord) throw new NotFound("POS order not found");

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
      throw new BadRequest("financialAccountId must belong to this point of sale");
    }

    const [acc] = await tx
      .select()
      .from(financialAccounts)
      .where(eq(financialAccounts.id, financialAccountId))
      .limit(1);
    if (!acc || acc.status !== "active") {
      throw new BadRequest("Financial account must be active");
    }

    const items = await tx.select().from(orderItems).where(eq(orderItems.order_id, ord.id));
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const itemIds = items.map((i) => i.id);

    const prevReturned =
      itemIds.length > 0
        ? await tx
            .select({
              orderItemId: posReturnLines.order_item_id,
              returnedQty: sql<string>`COALESCE(SUM(${posReturnLines.quantity}), 0)`,
            })
            .from(posReturnLines)
            .where(inArray(posReturnLines.order_item_id, itemIds))
            .groupBy(posReturnLines.order_item_id)
        : [];
    const retMap = new Map(prevReturned.map((r) => [r.orderItemId, toNum(r.returnedQty, 0)]));

    let totalReturnAmount = 0;
    const preparedLines: Array<{
      orderItem: typeof orderItems.$inferSelect;
      qty: number;
      lineAmount: number;
      serials: string[];
      hasSerial: boolean;
    }> = [];

    for (const reqLine of lines) {
      const oi = itemMap.get(reqLine.orderProductId);
      if (!oi || !oi.product_id) throw new BadRequest("Order line not found on this order");

      const alreadyRet = retMap.get(oi.id) ?? 0;
      const returnable = round2(oi.quantity - alreadyRet);
      const qty = toNum(reqLine.quantity, 0);
      if (qty <= 0 || qty > returnable) {
        throw new ConflictError("Return quantity exceeds returnable quantity");
      }

      const [prod] = await tx
        .select({ has_serial: products.has_serial })
        .from(products)
        .where(eq(products.id, oi.product_id))
        .limit(1);
      const hasSerial = Boolean(prod?.has_serial);
      const lineSerials = Array.isArray(reqLine.serials) ? reqLine.serials : [];
      validateSerialList(hasSerial, qty, lineSerials);

      const lineAmount = round2((toNum(oi.final_price, 0) / oi.quantity) * qty);
      totalReturnAmount = round2(totalReturnAmount + lineAmount);

      preparedLines.push({
        orderItem: oi,
        qty,
        lineAmount,
        serials: lineSerials,
        hasSerial,
      });
    }

    // Due-first refund protection
    const currentDue = round2(toNum(ord.due_amount, 0));
    const currentPaid = round2(toNum(ord.paid_amount, 0));
    const dueDeducted = round2(Math.min(totalReturnAmount, currentDue));
    const excessAfterDue = round2(totalReturnAmount - dueDeducted);
    const refundAmount = round2(Math.min(excessAfterDue, currentPaid));

    if (refundAmount > 0) {
      const nextAccBal = round2(toNum(acc.balance, 0) - refundAmount);
      if (nextAccBal < 0) {
        throw new ConflictError("Insufficient financial account balance for refund");
      }
      await tx
        .update(financialAccounts)
        .set({ balance: toDecimalStr(nextAccBal, 2) })
        .where(eq(financialAccounts.id, acc.id));
    }

    const returnId = randomUUID();
    await tx.insert(posReturns).values({
      id: returnId,
      order_id: ord.id,
      order_number: ord.order_number,
      branch_id: c.branchId!,
      point_of_sale_id: c.pointOfSaleId!,
      cashier_id: c.id,
      cashier_shift_id: c.cashierShiftId!,
      financial_account_id: acc.id,
      total_amount: toDecimalStr(totalReturnAmount, 2),
      refunded_amount: toDecimalStr(refundAmount, 2),
      due_deducted_amount: toDecimalStr(dueDeducted, 2),
    });

    const loc = { branchId: c.branchId!, warehouseId: null as string | null };
    for (const pl of preparedLines) {
      await tx.insert(posReturnLines).values({
        id: randomUUID(),
        return_id: returnId,
        order_item_id: pl.orderItem.id,
        product_id: pl.orderItem.product_id!,
        product_value_id: pl.orderItem.product_value_id ?? null,
        quantity: toDecimalStr(pl.qty, 3),
        amount: toDecimalStr(pl.lineAmount, 2),
        serials: pl.serials,
      });

      if (pl.hasSerial) {
        await addSerialsToLocation(
          tx,
          loc,
          pl.orderItem.product_id!,
          pl.orderItem.product_value_id ?? null,
          pl.serials
        );
      }
      await adjustLocationStock(
        tx,
        loc,
        pl.orderItem.product_id!,
        pl.orderItem.product_value_id ?? null,
        pl.qty
      );

      await writeStockMovement(tx, {
        productId: pl.orderItem.product_id!,
        productValueId: pl.orderItem.product_value_id ?? null,
        type: "return",
        direction: "in",
        quantity: pl.qty,
        unitPrice: pl.qty > 0 ? round2(pl.lineAmount / pl.qty) : 0,
        total: pl.lineAmount,
        reference: ord.order_number,
        branchId: c.branchId!,
        partyType: ord.customer_id ? "customer" : null,
        partyId: ord.customer_id ?? null,
        partyName: ord.customer_name ?? null,
        serials: pl.serials,
        sourceType: "pos_return",
        sourceId: returnId,
      });
    }

    // Update order due/paid/status
    const nextDue = Math.max(0, round2(currentDue - dueDeducted));
    const nextPaid = Math.max(0, round2(currentPaid - refundAmount));
    const nextPayStatus = nextDue === 0 ? "paid" : nextPaid > 0 ? "partial" : "due";

    await tx
      .update(orders)
      .set({
        due_amount: toDecimalStr(nextDue, 2),
        paid_amount: toDecimalStr(nextPaid, 2),
        payment_status: nextPayStatus,
      })
      .where(eq(orders.id, ord.id));

    // Also reduce unpaid installment rows if dueDeducted > 0
    if (dueDeducted > 0) {
      const instRows = await tx
        .select()
        .from(orderInstallments)
        .where(eq(orderInstallments.order_id, ord.id))
        .orderBy(orderInstallments.month_number);

      let remReduce = dueDeducted;
      for (const inst of [...instRows].reverse()) {
        if (remReduce <= 0) break;
        if (inst.status === "paid") continue;
        const unpaid = round2(toNum(inst.amount, 0) - toNum(inst.paid_amount, 0));
        if (unpaid <= 0) continue;
        const cut = Math.min(remReduce, unpaid);
        const newAmt = round2(toNum(inst.amount, 0) - cut);
        const isPaidNow = newAmt <= toNum(inst.paid_amount, 0) + 0.005;
        await tx
          .update(orderInstallments)
          .set({
            amount: toDecimalStr(newAmt, 2),
            status: isPaidNow ? "paid" : inst.status,
            paid_at: isPaidNow ? new Date() : inst.paid_at,
          })
          .where(eq(orderInstallments.id, inst.id));
        remReduce = round2(remReduce - cut);
      }
    }

    // Update shift returnsBalance (only for actual cash/account refund)
    if (refundAmount > 0) {
      await tx
        .update(cashierShiftCashiers)
        .set({
          returns_balance: sql`${cashierShiftCashiers.returns_balance} + ${toDecimalStr(refundAmount, 2)}`,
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
          returns_balance: sql`${cashierShifts.returns_balance} + ${toDecimalStr(refundAmount, 2)}`,
        })
        .where(eq(cashierShifts.id, c.cashierShiftId!));
    }

    await writeLedgerEntry(tx, {
      transactionType: "return",
      actionType: "debit",
      amount: refundAmount,
      reference: ord.order_number,
      sourceType: "pos_return",
      sourceId: returnId,
    });

    return {
      id: returnId,
      orderId: ord.id,
      order_number: ord.order_number,
      totalAmount: totalReturnAmount,
      dueDeductedAmount: dueDeducted,
      refundedAmount: refundAmount,
      financialAccountId: acc.id,
    };
  });

  return SuccessResponse(res, result, 201);
}
