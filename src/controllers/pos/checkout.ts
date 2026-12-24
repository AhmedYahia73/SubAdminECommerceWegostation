import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, gt, inArray, like, or, sql } from "drizzle-orm";
import {
  branches,
  bundleBranchPrices,
  bundleItems,
  cashierShiftCashiers,
  cashierShifts,
  customers,
  financialAccounts,
  orderCart,
  orderInstallments,
  orderItems,
  orderPayments,
  orderProduct,
  orders,
  pointOfSaleFinancialAccounts,
  productBranchPrices,
  products,
  productValues,
  settings,
} from "../../models/schema";
import { BadRequest, ConflictError, ForbiddenError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import {
  getListPagination,
  round2,
  toDecimalStr,
  toNum,
} from "../../services/pos/helpers";
import {
  adjustStockQuantity,
  assertSerialsAtLocation,
  moveSerials,
  validateSerialsInput,
} from "../../services/pos/stockService";
import { writeLedgerEntry } from "../../services/pos/ledgerService";
import { writeStockMovement } from "../../services/pos/movementService";
import { parseJsonIfNeeded } from "../../utils/localization";
import { formatPosOrder } from "../sub_admin/posOrders";

function sameSortedIds(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
}

function addMonthsToDateStr(base: Date, monthsToAdd: number): string {
  const d = new Date(base);
  d.setMonth(d.getMonth() + monthsToAdd);
  return d.toISOString().slice(0, 10);
}

function buildInstallmentPlan(params: {
  finalPrice: number;
  downPayment: number;
  months: number;
  interestRate: number;
  minDownPaymentPercent: number;
  maxMonths: number;
}) {
  const { finalPrice, downPayment, months, interestRate, minDownPaymentPercent, maxMonths } =
    params;

  if (months < 1 || months > maxMonths) {
    throw new BadRequest(`Installment months must be between 1 and ${maxMonths}`);
  }

  // Flat percentage increase on total final_price
  const interestAmount = round2((finalPrice * interestRate) / 100);
  const totalWithInterest = round2(finalPrice + interestAmount);
  const minDownPayment = round2((finalPrice * minDownPaymentPercent) / 100);

  if (downPayment < minDownPayment) {
    throw new BadRequest(
      `downPayment must be at least ${minDownPayment} (${minDownPaymentPercent}% of order total)`
    );
  }
  if (downPayment >= totalWithInterest) {
    throw new BadRequest("downPayment must be less than totalWithInterest");
  }

  const financedAmount = round2(totalWithInterest - downPayment);
  const baseMonthly = round2(financedAmount / months);
  const now = new Date();
  const schedule: Array<{ month: number; amount: number; dueDate: string }> = [];

  let allocated = 0;
  for (let m = 1; m <= months; m++) {
    const amt = m === months ? round2(financedAmount - allocated) : baseMonthly;
    allocated = round2(allocated + amt);
    schedule.push({
      month: m,
      amount: amt,
      dueDate: addMonthsToDateStr(now, m),
    });
  }

  return {
    final_price: finalPrice,
    interestRate,
    interestAmount,
    totalWithInterest,
    downPayment: round2(downPayment),
    minDownPayment,
    months,
    maxMonths,
    financedAmount,
    monthlyAmount: baseMonthly,
    schedule,
  };
}

async function getInstallmentSettings(db: Request["db"]) {
  const [s] = await db.select().from(settings).limit(1);
  return {
    interestRate: toNum(s?.installment_interest_rate, 0),
    minDownPaymentPercent: toNum(s?.installment_min_down_payment_percent, 0),
    maxMonths: Number(s?.installment_max_months ?? 12) || 12,
  };
}

async function validatePosPaymentAccounts(
  tx: Request["db"],
  pointOfSaleId: string,
  payments: Array<{ method: "cash" | "visa"; financialAccountId: string; amount: number }>
) {
  if (payments.length === 0) return new Map<string, typeof financialAccounts.$inferSelect>();

  const links = await tx
    .select({ accountId: pointOfSaleFinancialAccounts.financial_account_id })
    .from(pointOfSaleFinancialAccounts)
    .where(eq(pointOfSaleFinancialAccounts.point_of_sale_id, pointOfSaleId));
  const allowedIds = new Set(links.map((l) => l.accountId));

  const reqIds = Array.from(new Set(payments.map((p) => p.financialAccountId)));
  for (const id of reqIds) {
    if (!allowedIds.has(id)) {
      throw new BadRequest(`Financial account ${id} is not linked to this point of sale`);
    }
  }

  const accRows = await tx
    .select()
    .from(financialAccounts)
    .where(inArray(financialAccounts.id, reqIds));
  const accMap = new Map(accRows.map((a) => [a.id, a]));

  for (const p of payments) {
    const acc = accMap.get(p.financialAccountId);
    if (!acc || acc.status !== "active") {
      throw new BadRequest("Financial account must be active");
    }
    if (p.method === "cash" && !acc.is_default) {
      // Allow cash only on default cash account or validate cleanly
      throw new BadRequest("Cash payment must use the default Cash financial account");
    }
  }

  return accMap;
}

export async function installmentPreview(req: Request, res: Response) {
  const db = req.db;
  const { unique_key, customer_id, downPayment, months } = req.body as {
    unique_key: string;
    customer_id: string;
    downPayment: number;
    months: number;
  };

  const [cust] = await db
    .select()
    .from(customers)
    .where(eq(customers.id, customer_id))
    .limit(1);
  if (!cust) throw new NotFound("Customer not found");
  if (!cust.allow_installment) {
    throw new ForbiddenError("Customer is not permitted for installment checkout");
  }

  const [cart] = await db
    .select()
    .from(orderCart)
    .where(eq(orderCart.unique_key, unique_key))
    .limit(1);
  if (!cart) throw new BadRequest("Cart is empty");

  const cartLines = await db
    .select({ id: orderProduct.id })
    .from(orderProduct)
    .where(eq(orderProduct.order_cart_id, cart.id));
  if (cartLines.length === 0) throw new BadRequest("Cart is empty");

  const cfg = await getInstallmentSettings(db);
  const plan = buildInstallmentPlan({
    finalPrice: toNum(cart.final_price, 0),
    downPayment: toNum(downPayment, 0),
    months: Math.trunc(Number(months)),
    interestRate: cfg.interestRate,
    minDownPaymentPercent: cfg.minDownPaymentPercent,
    maxMonths: cfg.maxMonths,
  });

  return SuccessResponse(res, plan, 200);
}

export async function posCheckout(req: Request, res: Response) {
  const db = req.db;
  const c = req.cashier!;
  const {
    unique_key,
    paymentType,
    customer_id,
    downPayment,
    months,
    payments = [],
    serials = [],
  } = req.body as {
    unique_key: string;
    paymentType: "full" | "installment" | "due";
    customer_id?: string | null;
    downPayment?: number;
    months?: number;
    payments?: Array<{ method: "cash" | "visa"; financialAccountId: string; amount: number }>;
    serials?: Array<{ orderProductId: string; serials: string[] }>;
  };

  const orderId = await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];

    const [cart] = await tx
      .select()
      .from(orderCart)
      .where(eq(orderCart.unique_key, unique_key))
      .limit(1);
    if (!cart) throw new BadRequest("Cart is empty");

    const cartLines = await tx
      .select()
      .from(orderProduct)
      .where(eq(orderProduct.order_cart_id, cart.id));
    if (cartLines.length === 0) throw new BadRequest("Cart is empty");

    const resolvedCustomerId = customer_id ?? cart.customer_id ?? null;
    let custRow: typeof customers.$inferSelect | null = null;
    if (resolvedCustomerId) {
      const [found] = await tx
        .select()
        .from(customers)
        .where(eq(customers.id, resolvedCustomerId))
        .limit(1);
      if (!found) throw new NotFound("Customer not found");
      custRow = found;
    }

    if (paymentType === "due") {
      if (!custRow) throw new BadRequest("customer_id is required for due checkout");
      if (!custRow.allow_due) {
        throw new ForbiddenError("Customer is not permitted for due checkout");
      }
    }
    if (paymentType === "installment") {
      if (!custRow) throw new BadRequest("customer_id is required for installment checkout");
      if (!custRow.allow_installment) {
        throw new ForbiddenError("Customer is not permitted for installment checkout");
      }
      if (downPayment === undefined || months === undefined) {
        throw new BadRequest("downPayment and months are required for installment checkout");
      }
    }

    const cartPrice = round2(toNum(cart.price, 0));
    const cartDiscount = round2(toNum(cart.discount, 0));
    const cartTax = round2(toNum(cart.tax, 0));
    const cartFinal = round2(toNum(cart.final_price, 0));
    const paymentSum = round2(payments.reduce((s, p) => s + round2(toNum(p.amount, 0)), 0));

    let interestAmount = 0;
    let paidAmount = paymentSum;
    let dueAmount = 0;
    let paymentStatus: "paid" | "partial" | "due" = "paid";
    let instPlan: ReturnType<typeof buildInstallmentPlan> | null = null;

    if (paymentType === "full") {
      if (Math.abs(paymentSum - cartFinal) > 0.01) {
        throw new BadRequest("Payment sum must equal cart final_price for full checkout");
      }
      paidAmount = cartFinal;
      dueAmount = 0;
      paymentStatus = "paid";
    } else if (paymentType === "due") {
      if (paymentSum >= cartFinal) {
        throw new BadRequest("Payment sum must be less than cart final_price for due checkout");
      }
      dueAmount = round2(cartFinal - paymentSum);
      paymentStatus = paymentSum === 0 ? "due" : "partial";
    } else if (paymentType === "installment") {
      const cfg = await getInstallmentSettings(tx);
      instPlan = buildInstallmentPlan({
        finalPrice: cartFinal,
        downPayment: toNum(downPayment, 0),
        months: Math.trunc(Number(months)),
        interestRate: cfg.interestRate,
        minDownPaymentPercent: cfg.minDownPaymentPercent,
        maxMonths: cfg.maxMonths,
      });
      if (Math.abs(paymentSum - instPlan.downPayment) > 0.01) {
        throw new BadRequest("Payment sum must equal downPayment for installment checkout");
      }
      interestAmount = instPlan.interestAmount;
      paidAmount = instPlan.downPayment;
      dueAmount = instPlan.financedAmount;
      paymentStatus = paidAmount > 0 ? "partial" : "due";
    }

    const accMap = await validatePosPaymentAccounts(tx, c.pointOfSaleId!, payments);

    const [[branchRow], [shiftRow]] = await Promise.all([
      tx.select({ name: branches.name }).from(branches).where(eq(branches.id, c.branchId!)).limit(1),
      tx.select().from(cashierShifts).where(eq(cashierShifts.id, c.cashierShiftId!)).limit(1),
    ]);

    const newOrderId = randomUUID();
    const orderNumber = `${Date.now()}${Math.floor(100 + Math.random() * 900)}`;

    const paymentMethodLabel =
      payments.length === 0
        ? paymentType
        : Array.from(new Set(payments.map((p) => p.method))).join(" + ");

    await tx.insert(orders).values({
      id: newOrderId,
      order_number: orderNumber,
      price: toDecimalStr(cartPrice, 2),
      discount: toDecimalStr(cartDiscount, 2),
      tax: toDecimalStr(cartTax, 2),
      final_price: toDecimalStr(cartFinal, 2),
      shiping_price: "0.00",
      payment_method: paymentMethodLabel,
      customer_id: custRow?.id ?? null,
      customer_name: custRow?.name ?? null,
      customer_phone: custRow?.phone ?? null,
      is_guest: !custRow,
      type: "pos",
      branch_id: c.branchId!,
      branch_name: branchRow?.name ?? null,
      point_of_sale_id: c.pointOfSaleId!,
      point_of_sale_name: c.pointOfSaleName ?? null,
      cashier_id: c.id,
      cashier_name: c.name,
      cashier_shift_id: c.cashierShiftId!,
      shift_id: shiftRow?.shift_id ?? null,
      shift_name: shiftRow?.shift_name ?? null,
      status: "delivered",
      payment_status: paymentStatus,
      paid_amount: toDecimalStr(paidAmount, 2),
      due_amount: toDecimalStr(dueAmount, 2),
      interest_amount: toDecimalStr(interestAmount, 2),
      installment_months: instPlan?.months ?? null,
      installment_down_payment: instPlan ? toDecimalStr(instPlan.downPayment, 2) : null,
      installment_interest_rate: instPlan ? toDecimalStr(instPlan.interestRate, 2) : null,
    });

    // Map serials by cart line id
    const serialMap = new Map(serials.map((s) => [s.orderProductId, s.serials]));

    for (const line of cartLines) {
      let pvId: string | null = null;
      const lineSerials = serialMap.get(line.id) ?? [];

      if (line.product_id) {
        const [prod] = await tx
          .select()
          .from(products)
          .where(eq(products.id, line.product_id))
          .limit(1);
        if (!prod) throw new NotFound("Product in cart no longer exists");
        if (prod.visibility === "online") {
          throw new BadRequest("Product in cart is not available for POS");
        }
        const [bp] = await tx
          .select({ active: productBranchPrices.active })
          .from(productBranchPrices)
          .where(
            and(
              eq(productBranchPrices.branch_id, c.branchId!),
              eq(productBranchPrices.product_id, line.product_id)
            )
          )
          .limit(1);
        if (bp && !bp.active) {
          throw new BadRequest("Product in cart is inactive in this branch");
        }

        const pvs = await tx
          .select()
          .from(productValues)
          .where(eq(productValues.product_id, line.product_id));
        if (pvs.length > 0) {
          const parsedLineValIds = parseJsonIfNeeded(line.value_ids);
          const valIds = Array.isArray(parsedLineValIds) ? parsedLineValIds.map(String) : [];
          const foundPv = pvs.find((pv) => {
            const parsed = parseJsonIfNeeded(pv.value_ids);
            return sameSortedIds(Array.isArray(parsed) ? parsed.map(String) : [], valIds);
          });
          pvId = foundPv?.id ?? null;
        }

        const validSerials = validateSerialsInput(Boolean(prod.has_serial), line.quantity, lineSerials);
        if (Boolean(prod.has_serial)) {
          await assertSerialsAtLocation(tx, {
            productId: line.product_id,
            productValueId: pvId,
            branchId: c.branchId!,
            warehouseId: null,
            serials: validSerials,
          });
          await moveSerials(tx, {
            productId: line.product_id,
            serials: validSerials,
            toBranchId: c.branchId!,
            toWarehouseId: null,
            status: "sold",
          });
        }
        await adjustStockQuantity(tx, {
          productId: line.product_id,
          productValueId: pvId,
          branchId: c.branchId!,
          warehouseId: null,
          delta: -line.quantity,
          subdomain: req.subdomain,
        });

        const lineFinal = toNum(line.final_price, 0);
        const unitPrice = line.quantity > 0 ? round2(lineFinal / line.quantity) : 0;

        await writeLedgerEntry(tx, {
          transactionType: "sale",
          actionType: "credit",
          amount: lineFinal,
          reference: orderNumber,
          productId: line.product_id,
          sourceType: "order",
          sourceId: newOrderId,
        });

        await writeStockMovement(tx, {
          productId: line.product_id,
          productValueId: pvId,
          type: "sale",
          direction: "out",
          quantity: line.quantity,
          unitPrice,
          total: lineFinal,
          reference: orderNumber,
          branchId: c.branchId!,
          partyType: custRow ? "customer" : null,
          partyId: custRow?.id ?? null,
          partyName: custRow?.name ?? null,
          serials: lineSerials,
          sourceType: "order",
          sourceId: newOrderId,
        });
      } else if (line.bundle_id) {
        const [bbp] = await tx
          .select({ active: bundleBranchPrices.active })
          .from(bundleBranchPrices)
          .where(
            and(
              eq(bundleBranchPrices.branch_id, c.branchId!),
              eq(bundleBranchPrices.bundle_id, line.bundle_id)
            )
          )
          .limit(1);
        if (bbp && !bbp.active) {
          throw new BadRequest("Bundle in cart is inactive in this branch");
        }

        const bItems = await tx
          .select()
          .from(bundleItems)
          .where(eq(bundleItems.bundle_id, line.bundle_id));

        const lineFinal = toNum(line.final_price, 0);
        const perItemShare = bItems.length > 0 ? round2(lineFinal / bItems.length) : 0;

        for (const bi of bItems) {
          let biPvId: string | null = null;
          const pvs = await tx
            .select()
            .from(productValues)
            .where(eq(productValues.product_id, bi.product_id));
          if (pvs.length > 0) {
            const parsedBiVals = parseJsonIfNeeded(bi.values_ids);
            const biValIds = Array.isArray(parsedBiVals) ? parsedBiVals.map(String) : [];
            const foundPv =
              biValIds.length > 0
                ? pvs.find((pv) => {
                    const parsed = parseJsonIfNeeded(pv.value_ids);
                    return sameSortedIds(Array.isArray(parsed) ? parsed.map(String) : [], biValIds);
                  })
                : pvs[0];
            biPvId = foundPv?.id ?? null;
          }

          await adjustStockQuantity(tx, {
            productId: bi.product_id,
            productValueId: biPvId,
            branchId: c.branchId!,
            warehouseId: null,
            delta: -line.quantity,
            subdomain: req.subdomain,
          });

          await writeLedgerEntry(tx, {
            transactionType: "sale",
            actionType: "credit",
            amount: perItemShare,
            reference: orderNumber,
            productId: bi.product_id,
            sourceType: "order",
            sourceId: newOrderId,
          });

          await writeStockMovement(tx, {
            productId: bi.product_id,
            productValueId: biPvId,
            type: "sale",
            direction: "out",
            quantity: line.quantity,
            unitPrice: line.quantity > 0 ? round2(perItemShare / line.quantity) : 0,
            total: perItemShare,
            reference: orderNumber,
            branchId: c.branchId!,
            partyType: custRow ? "customer" : null,
            partyId: custRow?.id ?? null,
            partyName: custRow?.name ?? null,
            serials: [],
            sourceType: "order",
            sourceId: newOrderId,
          });
        }
      }

      await tx.insert(orderItems).values({
        id: randomUUID(),
        order_id: newOrderId,
        product_id: line.product_id ?? null,
        product_value_id: pvId,
        bundle_id: line.bundle_id ?? null,
        value_ids: (() => {
          const parsed = parseJsonIfNeeded(line.value_ids);
          return Array.isArray(parsed) ? parsed.map(String) : [];
        })(),
        quantity: line.quantity,
        price: line.price,
        discount: line.discount,
        tax: line.tax,
        final_price: line.final_price,
      });
    }

    // Record payments & update financial account balances + cashier cashSales
    let cashCollectedNow = 0;
    for (const p of payments) {
      const amt = round2(toNum(p.amount, 0));
      const acc = accMap.get(p.financialAccountId)!;
      await tx.insert(orderPayments).values({
        id: randomUUID(),
        order_id: newOrderId,
        financial_account_id: acc.id,
        method: p.method,
        amount: toDecimalStr(amt, 2),
        cashier_id: c.id,
        cashier_shift_id: c.cashierShiftId!,
        point_of_sale_id: c.pointOfSaleId!,
        is_due_payment: false,
      });
      await tx
        .update(financialAccounts)
        .set({ balance: sql`${financialAccounts.balance} + ${toDecimalStr(amt, 2)}` })
        .where(eq(financialAccounts.id, acc.id));

      if (p.method === "cash" || acc.is_default) {
        cashCollectedNow = round2(cashCollectedNow + amt);
      }
    }

    if (cashCollectedNow > 0) {
      await tx
        .update(cashierShiftCashiers)
        .set({
          cash_sales: sql`${cashierShiftCashiers.cash_sales} + ${toDecimalStr(cashCollectedNow, 2)}`,
        })
        .where(
          and(
            eq(cashierShiftCashiers.cashier_shift_id, c.cashierShiftId!),
            eq(cashierShiftCashiers.cashier_id, c.id)
          )
        );
    }

    // Store installment schedule if installment checkout
    if (instPlan) {
      for (const row of instPlan.schedule) {
        await tx.insert(orderInstallments).values({
          id: randomUUID(),
          order_id: newOrderId,
          month_number: row.month,
          amount: toDecimalStr(row.amount, 2),
          paid_amount: "0.00",
          due_date: row.dueDate,
          status: "pending",
        });
      }
    }

    // Update customer order_num & order_sum
    if (custRow) {
      await tx
        .update(customers)
        .set({
          order_num: sql`${customers.order_num} + 1`,
          order_sum: sql`${customers.order_sum} + ${Math.round(cartFinal + interestAmount)}`,
        })
        .where(eq(customers.id, custRow.id));
    }

    // Clear the cart
    await tx.delete(orderProduct).where(eq(orderProduct.order_cart_id, cart.id));
    await tx.delete(orderCart).where(eq(orderCart.id, cart.id));

    return newOrderId;
  });

  const [createdOrder] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  return SuccessResponse(res, { order: await formatPosOrder(db, createdOrder) }, 201);
}

export async function listDueCustomers(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);

  const dueOrders = await db
    .select()
    .from(orders)
    .where(and(eq(orders.type, "pos"), gt(orders.due_amount, "0.00")))
    .orderBy(desc(orders.createdAt));

  const customerIds = Array.from(
    new Set(dueOrders.map((o) => o.customer_id).filter(Boolean) as string[])
  );
  if (customerIds.length === 0) {
    return SuccessResponse(res, { items: [], page, limit, total: 0 }, 200);
  }

  const custConds = [inArray(customers.id, customerIds)];
  if (search) {
    custConds.push(
      or(like(customers.name, `%${search}%`), like(customers.phone, `%${search}%`))!
    );
  }
  const custRows = await db
    .select()
    .from(customers)
    .where(and(...custConds));

  const ordersByCust = new Map<string, typeof dueOrders>();
  for (const o of dueOrders) {
    if (!o.customer_id) continue;
    const arr = ordersByCust.get(o.customer_id) ?? [];
    arr.push(o);
    ordersByCust.set(o.customer_id, arr);
  }

  const dueOrderIds = dueOrders.map((o) => o.id);
  const instRows =
    dueOrderIds.length > 0
      ? await db
          .select()
          .from(orderInstallments)
          .where(inArray(orderInstallments.order_id, dueOrderIds))
          .orderBy(orderInstallments.due_date)
      : [];

  const instByOrder = new Map<string, typeof instRows>();
  for (const inst of instRows) {
    const arr = instByOrder.get(inst.order_id) ?? [];
    arr.push(inst);
    instByOrder.set(inst.order_id, arr);
  }

  const todayStr = new Date().toISOString().slice(0, 10);

  const allItems = custRows.map((cust) => {
    const cOrders = ordersByCust.get(cust.id) ?? [];
    const totalDue = round2(cOrders.reduce((s, o) => s + toNum(o.due_amount, 0), 0));

    let nextDueDate: string | null = null;
    let overdueAmount = 0;

    for (const o of cOrders) {
      const oInsts = instByOrder.get(o.id) ?? [];
      for (const inst of oInsts) {
        if (inst.status === "paid") continue;
        const unpaid = Math.max(0, round2(toNum(inst.amount, 0) - toNum(inst.paid_amount, 0)));
        if (unpaid <= 0) continue;
        if (!nextDueDate || inst.due_date < nextDueDate) {
          nextDueDate = inst.due_date;
        }
        if (inst.due_date < todayStr) {
          overdueAmount = round2(overdueAmount + unpaid);
        }
      }
    }

    return {
      customerId: cust.id,
      name: cust.name,
      phone: cust.phone,
      ordersCount: cOrders.length,
      dueAmount: totalDue,
      nextDueDate,
      overdueAmount,
      isOverdue: overdueAmount > 0,
      orders: cOrders.map((o) => ({
        id: o.id,
        order_number: o.order_number,
        dueAmount: toNum(o.due_amount, 0),
        paymentStatus: o.payment_status,
      })),
    };
  });

  const total = allItems.length;
  const items = allItems.slice(offset, offset + limit);
  return SuccessResponse(res, { items, page, limit, total }, 200);
}

export async function payDueOrder(req: Request, res: Response) {
  const db = req.db;
  const c = req.cashier!;
  const { id } = req.params;
  const { payments } = req.body as {
    payments: Array<{ method: "cash" | "visa"; financialAccountId: string; amount: number }>;
  };

  await db.transaction(async (rawTx) => {
    const tx = rawTx as unknown as Request["db"];
    const [ord] = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, id), eq(orders.type, "pos")))
      .limit(1);
    if (!ord) throw new NotFound("Order not found");

    const currentDue = round2(toNum(ord.due_amount, 0));
    if (currentDue <= 0) throw new BadRequest("Order has no due amount");

    const paySum = round2(payments.reduce((s, p) => s + round2(toNum(p.amount, 0)), 0));
    if (paySum <= 0 || paySum > currentDue + 0.01) {
      throw new BadRequest("Payment sum must be greater than 0 and not exceed dueAmount");
    }

    const accMap = await validatePosPaymentAccounts(tx, c.pointOfSaleId!, payments);

    let cashCollectedNow = 0;
    for (const p of payments) {
      const amt = round2(toNum(p.amount, 0));
      const acc = accMap.get(p.financialAccountId)!;
      await tx.insert(orderPayments).values({
        id: randomUUID(),
        order_id: ord.id,
        financial_account_id: acc.id,
        method: p.method,
        amount: toDecimalStr(amt, 2),
        cashier_id: c.id,
        cashier_shift_id: c.cashierShiftId!,
        point_of_sale_id: c.pointOfSaleId!,
        is_due_payment: true,
      });
      await tx
        .update(financialAccounts)
        .set({ balance: sql`${financialAccounts.balance} + ${toDecimalStr(amt, 2)}` })
        .where(eq(financialAccounts.id, acc.id));

      if (p.method === "cash" || acc.is_default) {
        cashCollectedNow = round2(cashCollectedNow + amt);
      }
    }

    if (cashCollectedNow > 0) {
      await tx
        .update(cashierShiftCashiers)
        .set({
          cash_sales: sql`${cashierShiftCashiers.cash_sales} + ${toDecimalStr(cashCollectedNow, 2)}`,
        })
        .where(
          and(
            eq(cashierShiftCashiers.cashier_shift_id, c.cashierShiftId!),
            eq(cashierShiftCashiers.cashier_id, c.id)
          )
        );
    }

    const nextPaid = round2(toNum(ord.paid_amount, 0) + paySum);
    const nextDue = Math.max(0, round2(currentDue - paySum));
    const nextStatus = nextDue === 0 ? "paid" : "partial";

    await tx
      .update(orders)
      .set({
        paid_amount: toDecimalStr(nextPaid, 2),
        due_amount: toDecimalStr(nextDue, 2),
        payment_status: nextStatus,
      })
      .where(eq(orders.id, ord.id));

    // Allocate payment FIFO across pending/partial installment schedule rows
    const instRows = await tx
      .select()
      .from(orderInstallments)
      .where(eq(orderInstallments.order_id, ord.id))
      .orderBy(orderInstallments.month_number);

    let remaining = paySum;
    for (const inst of instRows) {
      if (remaining <= 0) break;
      if (inst.status === "paid") continue;
      const instDue = round2(toNum(inst.amount, 0) - toNum(inst.paid_amount, 0));
      if (instDue <= 0) continue;
      const apply = Math.min(remaining, instDue);
      const newInstPaid = round2(toNum(inst.paid_amount, 0) + apply);
      const isNowPaid = newInstPaid >= round2(toNum(inst.amount, 0)) - 0.005;
      await tx
        .update(orderInstallments)
        .set({
          paid_amount: toDecimalStr(newInstPaid, 2),
          status: isNowPaid ? "paid" : "partial",
          paid_at: isNowPaid ? new Date() : null,
        })
        .where(eq(orderInstallments.id, inst.id));
      remaining = round2(remaining - apply);
    }
  });

  const [updated] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  return SuccessResponse(res, { order: await formatPosOrder(db, updated) }, 200);
}
