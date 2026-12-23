"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.installmentPreview = installmentPreview;
exports.posCheckout = posCheckout;
exports.listDueCustomers = listDueCustomers;
exports.payDueOrder = payDueOrder;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const stockService_1 = require("../../services/pos/stockService");
const ledgerService_1 = require("../../services/pos/ledgerService");
const movementService_1 = require("../../services/pos/movementService");
const localization_1 = require("../../utils/localization");
const posOrders_1 = require("../sub_admin/posOrders");
function sameSortedIds(a, b) {
    if (a.length !== b.length)
        return false;
    const sa = [...a].sort();
    const sb = [...b].sort();
    return sa.every((v, i) => v === sb[i]);
}
function addMonthsToDateStr(base, monthsToAdd) {
    const d = new Date(base);
    d.setMonth(d.getMonth() + monthsToAdd);
    return d.toISOString().slice(0, 10);
}
function buildInstallmentPlan(params) {
    const { finalPrice, downPayment, months, interestRate, minDownPaymentPercent, maxMonths } = params;
    if (months < 1 || months > maxMonths) {
        throw new Errors_1.BadRequest(`Installment months must be between 1 and ${maxMonths}`);
    }
    // Flat percentage increase on total final_price
    const interestAmount = (0, helpers_1.round2)((finalPrice * interestRate) / 100);
    const totalWithInterest = (0, helpers_1.round2)(finalPrice + interestAmount);
    const minDownPayment = (0, helpers_1.round2)((finalPrice * minDownPaymentPercent) / 100);
    if (downPayment < minDownPayment) {
        throw new Errors_1.BadRequest(`downPayment must be at least ${minDownPayment} (${minDownPaymentPercent}% of order total)`);
    }
    if (downPayment >= totalWithInterest) {
        throw new Errors_1.BadRequest("downPayment must be less than totalWithInterest");
    }
    const financedAmount = (0, helpers_1.round2)(totalWithInterest - downPayment);
    const baseMonthly = (0, helpers_1.round2)(financedAmount / months);
    const now = new Date();
    const schedule = [];
    let allocated = 0;
    for (let m = 1; m <= months; m++) {
        const amt = m === months ? (0, helpers_1.round2)(financedAmount - allocated) : baseMonthly;
        allocated = (0, helpers_1.round2)(allocated + amt);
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
        downPayment: (0, helpers_1.round2)(downPayment),
        minDownPayment,
        months,
        maxMonths,
        financedAmount,
        monthlyAmount: baseMonthly,
        schedule,
    };
}
async function getInstallmentSettings(db) {
    const [s] = await db.select().from(schema_1.settings).limit(1);
    return {
        interestRate: (0, helpers_1.toNum)(s?.installment_interest_rate, 0),
        minDownPaymentPercent: (0, helpers_1.toNum)(s?.installment_min_down_payment_percent, 0),
        maxMonths: Number(s?.installment_max_months ?? 12) || 12,
    };
}
async function validatePosPaymentAccounts(tx, pointOfSaleId, payments) {
    if (payments.length === 0)
        return new Map();
    const links = await tx
        .select({ accountId: schema_1.pointOfSaleFinancialAccounts.financial_account_id })
        .from(schema_1.pointOfSaleFinancialAccounts)
        .where((0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.point_of_sale_id, pointOfSaleId));
    const allowedIds = new Set(links.map((l) => l.accountId));
    const reqIds = Array.from(new Set(payments.map((p) => p.financialAccountId)));
    for (const id of reqIds) {
        if (!allowedIds.has(id)) {
            throw new Errors_1.BadRequest(`Financial account ${id} is not linked to this point of sale`);
        }
    }
    const accRows = await tx
        .select()
        .from(schema_1.financialAccounts)
        .where((0, drizzle_orm_1.inArray)(schema_1.financialAccounts.id, reqIds));
    const accMap = new Map(accRows.map((a) => [a.id, a]));
    for (const p of payments) {
        const acc = accMap.get(p.financialAccountId);
        if (!acc || acc.status !== "active") {
            throw new Errors_1.BadRequest("Financial account must be active");
        }
        if (p.method === "cash" && !acc.is_default) {
            // Allow cash only on default cash account or validate cleanly
            throw new Errors_1.BadRequest("Cash payment must use the default Cash financial account");
        }
    }
    return accMap;
}
async function installmentPreview(req, res) {
    const db = req.db;
    const { unique_key, customer_id, downPayment, months } = req.body;
    const [cust] = await db
        .select()
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.eq)(schema_1.customers.id, customer_id))
        .limit(1);
    if (!cust)
        throw new Errors_1.NotFound("Customer not found");
    if (!cust.allow_installment) {
        throw new Errors_1.ForbiddenError("Customer is not permitted for installment checkout");
    }
    const [cart] = await db
        .select()
        .from(schema_1.orderCart)
        .where((0, drizzle_orm_1.eq)(schema_1.orderCart.unique_key, unique_key))
        .limit(1);
    if (!cart)
        throw new Errors_1.BadRequest("Cart is empty");
    const cartLines = await db
        .select({ id: schema_1.orderProduct.id })
        .from(schema_1.orderProduct)
        .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cart.id));
    if (cartLines.length === 0)
        throw new Errors_1.BadRequest("Cart is empty");
    const cfg = await getInstallmentSettings(db);
    const plan = buildInstallmentPlan({
        finalPrice: (0, helpers_1.toNum)(cart.final_price, 0),
        downPayment: (0, helpers_1.toNum)(downPayment, 0),
        months: Math.trunc(Number(months)),
        interestRate: cfg.interestRate,
        minDownPaymentPercent: cfg.minDownPaymentPercent,
        maxMonths: cfg.maxMonths,
    });
    return (0, response_1.SuccessResponse)(res, plan, 200);
}
async function posCheckout(req, res) {
    const db = req.db;
    const c = req.cashier;
    const { unique_key, paymentType, customer_id, downPayment, months, payments, serials } = req.body;
    const orderId = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const [cart] = await tx
            .select()
            .from(schema_1.orderCart)
            .where((0, drizzle_orm_1.eq)(schema_1.orderCart.unique_key, unique_key))
            .limit(1);
        if (!cart)
            throw new Errors_1.BadRequest("Cart is empty");
        const cartLines = await tx
            .select()
            .from(schema_1.orderProduct)
            .where((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cart.id));
        if (cartLines.length === 0)
            throw new Errors_1.BadRequest("Cart is empty");
        const resolvedCustomerId = customer_id ?? cart.customer_id ?? null;
        let custRow = null;
        if (resolvedCustomerId) {
            const [found] = await tx
                .select()
                .from(schema_1.customers)
                .where((0, drizzle_orm_1.eq)(schema_1.customers.id, resolvedCustomerId))
                .limit(1);
            if (!found)
                throw new Errors_1.NotFound("Customer not found");
            custRow = found;
        }
        if (paymentType === "due") {
            if (!custRow)
                throw new Errors_1.BadRequest("customer_id is required for due checkout");
            if (!custRow.allow_due) {
                throw new Errors_1.ForbiddenError("Customer is not permitted for due checkout");
            }
        }
        if (paymentType === "installment") {
            if (!custRow)
                throw new Errors_1.BadRequest("customer_id is required for installment checkout");
            if (!custRow.allow_installment) {
                throw new Errors_1.ForbiddenError("Customer is not permitted for installment checkout");
            }
            if (downPayment === undefined || months === undefined) {
                throw new Errors_1.BadRequest("downPayment and months are required for installment checkout");
            }
        }
        const cartPrice = (0, helpers_1.round2)((0, helpers_1.toNum)(cart.price, 0));
        const cartDiscount = (0, helpers_1.round2)((0, helpers_1.toNum)(cart.discount, 0));
        const cartTax = (0, helpers_1.round2)((0, helpers_1.toNum)(cart.tax, 0));
        const cartFinal = (0, helpers_1.round2)((0, helpers_1.toNum)(cart.final_price, 0));
        const paymentSum = (0, helpers_1.round2)(payments.reduce((s, p) => s + (0, helpers_1.round2)((0, helpers_1.toNum)(p.amount, 0)), 0));
        let interestAmount = 0;
        let paidAmount = paymentSum;
        let dueAmount = 0;
        let paymentStatus = "paid";
        let instPlan = null;
        if (paymentType === "full") {
            if (Math.abs(paymentSum - cartFinal) > 0.01) {
                throw new Errors_1.BadRequest("Payment sum must equal cart final_price for full checkout");
            }
            paidAmount = cartFinal;
            dueAmount = 0;
            paymentStatus = "paid";
        }
        else if (paymentType === "due") {
            if (paymentSum >= cartFinal) {
                throw new Errors_1.BadRequest("Payment sum must be less than cart final_price for due checkout");
            }
            dueAmount = (0, helpers_1.round2)(cartFinal - paymentSum);
            paymentStatus = paymentSum === 0 ? "due" : "partial";
        }
        else if (paymentType === "installment") {
            const cfg = await getInstallmentSettings(tx);
            instPlan = buildInstallmentPlan({
                finalPrice: cartFinal,
                downPayment: (0, helpers_1.toNum)(downPayment, 0),
                months: Math.trunc(Number(months)),
                interestRate: cfg.interestRate,
                minDownPaymentPercent: cfg.minDownPaymentPercent,
                maxMonths: cfg.maxMonths,
            });
            if (Math.abs(paymentSum - instPlan.downPayment) > 0.01) {
                throw new Errors_1.BadRequest("Payment sum must equal downPayment for installment checkout");
            }
            interestAmount = instPlan.interestAmount;
            paidAmount = instPlan.downPayment;
            dueAmount = instPlan.financedAmount;
            paymentStatus = paidAmount > 0 ? "partial" : "due";
        }
        const accMap = await validatePosPaymentAccounts(tx, c.pointOfSaleId, payments);
        const [[branchRow], [shiftRow]] = await Promise.all([
            tx.select({ name: schema_1.branches.name }).from(schema_1.branches).where((0, drizzle_orm_1.eq)(schema_1.branches.id, c.branchId)).limit(1),
            tx.select().from(schema_1.cashierShifts).where((0, drizzle_orm_1.eq)(schema_1.cashierShifts.id, c.cashierShiftId)).limit(1),
        ]);
        const newOrderId = (0, crypto_1.randomUUID)();
        const orderNumber = `${Date.now()}${Math.floor(100 + Math.random() * 900)}`;
        const paymentMethodLabel = payments.length === 0
            ? paymentType
            : Array.from(new Set(payments.map((p) => p.method))).join(" + ");
        await tx.insert(schema_1.orders).values({
            id: newOrderId,
            order_number: orderNumber,
            price: (0, helpers_1.toDecimalStr)(cartPrice, 2),
            discount: (0, helpers_1.toDecimalStr)(cartDiscount, 2),
            tax: (0, helpers_1.toDecimalStr)(cartTax, 2),
            final_price: (0, helpers_1.toDecimalStr)(cartFinal, 2),
            shiping_price: "0.00",
            payment_method: paymentMethodLabel,
            customer_id: custRow?.id ?? null,
            customer_name: custRow?.name ?? null,
            customer_phone: custRow?.phone ?? null,
            is_guest: !custRow,
            type: "pos",
            branch_id: c.branchId,
            branch_name: branchRow?.name ?? null,
            point_of_sale_id: c.pointOfSaleId,
            point_of_sale_name: c.pointOfSaleName ?? null,
            cashier_id: c.id,
            cashier_name: c.name,
            cashier_shift_id: c.cashierShiftId,
            shift_id: shiftRow?.shift_id ?? null,
            shift_name: shiftRow?.shift_name ?? null,
            status: "delivered",
            payment_status: paymentStatus,
            paid_amount: (0, helpers_1.toDecimalStr)(paidAmount, 2),
            due_amount: (0, helpers_1.toDecimalStr)(dueAmount, 2),
            interest_amount: (0, helpers_1.toDecimalStr)(interestAmount, 2),
            installment_months: instPlan?.months ?? null,
            installment_down_payment: instPlan ? (0, helpers_1.toDecimalStr)(instPlan.downPayment, 2) : null,
            installment_interest_rate: instPlan ? (0, helpers_1.toDecimalStr)(instPlan.interestRate, 2) : null,
        });
        // Map serials by cart line id
        const serialMap = new Map(serials.map((s) => [s.orderProductId, s.serials]));
        for (const line of cartLines) {
            let pvId = null;
            const lineSerials = serialMap.get(line.id) ?? [];
            if (line.product_id) {
                const [prod] = await tx
                    .select()
                    .from(schema_1.products)
                    .where((0, drizzle_orm_1.eq)(schema_1.products.id, line.product_id))
                    .limit(1);
                if (!prod)
                    throw new Errors_1.NotFound("Product in cart no longer exists");
                const pvs = await tx
                    .select()
                    .from(schema_1.productValues)
                    .where((0, drizzle_orm_1.eq)(schema_1.productValues.product_id, line.product_id));
                if (pvs.length > 0) {
                    const valIds = Array.isArray(line.value_ids) ? line.value_ids : [];
                    const foundPv = pvs.find((pv) => {
                        const parsed = (0, localization_1.parseJsonIfNeeded)(pv.value_ids);
                        return sameSortedIds(Array.isArray(parsed) ? parsed.map(String) : [], valIds);
                    });
                    pvId = foundPv?.id ?? null;
                }
                (0, stockService_1.validateSerialList)(Boolean(prod.has_serial), line.quantity, lineSerials);
                const loc = { branchId: c.branchId, warehouseId: null };
                if (Boolean(prod.has_serial)) {
                    await (0, stockService_1.removeSerialsFromLocation)(tx, loc, line.product_id, pvId, lineSerials);
                }
                await (0, stockService_1.adjustLocationStock)(tx, loc, line.product_id, pvId, -line.quantity);
                const lineFinal = (0, helpers_1.toNum)(line.final_price, 0);
                const unitPrice = line.quantity > 0 ? (0, helpers_1.round2)(lineFinal / line.quantity) : 0;
                await (0, ledgerService_1.writeLedgerEntry)(tx, {
                    transactionType: "sale",
                    actionType: "credit",
                    amount: lineFinal,
                    reference: orderNumber,
                    productId: line.product_id,
                    sourceType: "order",
                    sourceId: newOrderId,
                });
                await (0, movementService_1.writeStockMovement)(tx, {
                    productId: line.product_id,
                    productValueId: pvId,
                    type: "sale",
                    direction: "out",
                    quantity: line.quantity,
                    unitPrice,
                    total: lineFinal,
                    reference: orderNumber,
                    branchId: c.branchId,
                    partyType: custRow ? "customer" : null,
                    partyId: custRow?.id ?? null,
                    partyName: custRow?.name ?? null,
                    serials: lineSerials,
                    sourceType: "order",
                    sourceId: newOrderId,
                });
            }
            await tx.insert(schema_1.orderItems).values({
                id: (0, crypto_1.randomUUID)(),
                order_id: newOrderId,
                product_id: line.product_id ?? null,
                product_value_id: pvId,
                bundle_id: line.bundle_id ?? null,
                value_ids: Array.isArray(line.value_ids) ? line.value_ids : [],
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
            const amt = (0, helpers_1.round2)((0, helpers_1.toNum)(p.amount, 0));
            const acc = accMap.get(p.financialAccountId);
            await tx.insert(schema_1.orderPayments).values({
                id: (0, crypto_1.randomUUID)(),
                order_id: newOrderId,
                financial_account_id: acc.id,
                method: p.method,
                amount: (0, helpers_1.toDecimalStr)(amt, 2),
                cashier_id: c.id,
                cashier_shift_id: c.cashierShiftId,
                point_of_sale_id: c.pointOfSaleId,
                is_due_payment: false,
            });
            await tx
                .update(schema_1.financialAccounts)
                .set({ balance: (0, drizzle_orm_1.sql) `${schema_1.financialAccounts.balance} + ${(0, helpers_1.toDecimalStr)(amt, 2)}` })
                .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, acc.id));
            if (p.method === "cash" || acc.is_default) {
                cashCollectedNow = (0, helpers_1.round2)(cashCollectedNow + amt);
            }
        }
        if (cashCollectedNow > 0) {
            await tx
                .update(schema_1.cashierShiftCashiers)
                .set({
                cash_sales: (0, drizzle_orm_1.sql) `${schema_1.cashierShiftCashiers.cash_sales} + ${(0, helpers_1.toDecimalStr)(cashCollectedNow, 2)}`,
            })
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, c.cashierShiftId), (0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, c.id)));
        }
        // Store installment schedule if installment checkout
        if (instPlan) {
            for (const row of instPlan.schedule) {
                await tx.insert(schema_1.orderInstallments).values({
                    id: (0, crypto_1.randomUUID)(),
                    order_id: newOrderId,
                    month_number: row.month,
                    amount: (0, helpers_1.toDecimalStr)(row.amount, 2),
                    paid_amount: "0.00",
                    due_date: row.dueDate,
                    status: "pending",
                });
            }
        }
        // Update customer order_num & order_sum
        if (custRow) {
            await tx
                .update(schema_1.customers)
                .set({
                order_num: (0, drizzle_orm_1.sql) `${schema_1.customers.order_num} + 1`,
                order_sum: (0, drizzle_orm_1.sql) `${schema_1.customers.order_sum} + ${Math.round(cartFinal + interestAmount)}`,
            })
                .where((0, drizzle_orm_1.eq)(schema_1.customers.id, custRow.id));
        }
        // Clear the cart
        await tx.delete(schema_1.orderProduct).where((0, drizzle_orm_1.eq)(schema_1.orderProduct.order_cart_id, cart.id));
        await tx.delete(schema_1.orderCart).where((0, drizzle_orm_1.eq)(schema_1.orderCart.id, cart.id));
        return newOrderId;
    });
    const [createdOrder] = await db.select().from(schema_1.orders).where((0, drizzle_orm_1.eq)(schema_1.orders.id, orderId)).limit(1);
    return (0, response_1.SuccessResponse)(res, { order: await (0, posOrders_1.formatPosOrder)(db, createdOrder) }, 201);
}
async function listDueCustomers(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const dueOrders = await db
        .select()
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.type, "pos"), (0, drizzle_orm_1.gt)(schema_1.orders.due_amount, "0.00")))
        .orderBy((0, drizzle_orm_1.desc)(schema_1.orders.createdAt));
    const customerIds = Array.from(new Set(dueOrders.map((o) => o.customer_id).filter(Boolean)));
    if (customerIds.length === 0) {
        return (0, response_1.SuccessResponse)(res, { items: [], page, limit, total: 0 }, 200);
    }
    const custConds = [(0, drizzle_orm_1.inArray)(schema_1.customers.id, customerIds)];
    if (search) {
        custConds.push((0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.customers.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.customers.phone, `%${search}%`)));
    }
    const custRows = await db
        .select()
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.and)(...custConds));
    const ordersByCust = new Map();
    for (const o of dueOrders) {
        if (!o.customer_id)
            continue;
        const arr = ordersByCust.get(o.customer_id) ?? [];
        arr.push(o);
        ordersByCust.set(o.customer_id, arr);
    }
    const allItems = custRows.map((cust) => {
        const cOrders = ordersByCust.get(cust.id) ?? [];
        const totalDue = (0, helpers_1.round2)(cOrders.reduce((s, o) => s + (0, helpers_1.toNum)(o.due_amount, 0), 0));
        return {
            customerId: cust.id,
            name: cust.name,
            phone: cust.phone,
            dueAmount: totalDue,
            orders: cOrders.map((o) => ({
                id: o.id,
                order_number: o.order_number,
                dueAmount: (0, helpers_1.toNum)(o.due_amount, 0),
                paymentStatus: o.payment_status,
            })),
        };
    });
    const total = allItems.length;
    const items = allItems.slice(offset, offset + limit);
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total }, 200);
}
async function payDueOrder(req, res) {
    const db = req.db;
    const c = req.cashier;
    const { id } = req.params;
    const { payments } = req.body;
    await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const [ord] = await tx
            .select()
            .from(schema_1.orders)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.id, id), (0, drizzle_orm_1.eq)(schema_1.orders.type, "pos")))
            .limit(1);
        if (!ord)
            throw new Errors_1.NotFound("Order not found");
        const currentDue = (0, helpers_1.round2)((0, helpers_1.toNum)(ord.due_amount, 0));
        if (currentDue <= 0)
            throw new Errors_1.BadRequest("Order has no due amount");
        const paySum = (0, helpers_1.round2)(payments.reduce((s, p) => s + (0, helpers_1.round2)((0, helpers_1.toNum)(p.amount, 0)), 0));
        if (paySum <= 0 || paySum > currentDue + 0.01) {
            throw new Errors_1.BadRequest("Payment sum must be greater than 0 and not exceed dueAmount");
        }
        const accMap = await validatePosPaymentAccounts(tx, c.pointOfSaleId, payments);
        let cashCollectedNow = 0;
        for (const p of payments) {
            const amt = (0, helpers_1.round2)((0, helpers_1.toNum)(p.amount, 0));
            const acc = accMap.get(p.financialAccountId);
            await tx.insert(schema_1.orderPayments).values({
                id: (0, crypto_1.randomUUID)(),
                order_id: ord.id,
                financial_account_id: acc.id,
                method: p.method,
                amount: (0, helpers_1.toDecimalStr)(amt, 2),
                cashier_id: c.id,
                cashier_shift_id: c.cashierShiftId,
                point_of_sale_id: c.pointOfSaleId,
                is_due_payment: true,
            });
            await tx
                .update(schema_1.financialAccounts)
                .set({ balance: (0, drizzle_orm_1.sql) `${schema_1.financialAccounts.balance} + ${(0, helpers_1.toDecimalStr)(amt, 2)}` })
                .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, acc.id));
            if (p.method === "cash" || acc.is_default) {
                cashCollectedNow = (0, helpers_1.round2)(cashCollectedNow + amt);
            }
        }
        if (cashCollectedNow > 0) {
            await tx
                .update(schema_1.cashierShiftCashiers)
                .set({
                cash_sales: (0, drizzle_orm_1.sql) `${schema_1.cashierShiftCashiers.cash_sales} + ${(0, helpers_1.toDecimalStr)(cashCollectedNow, 2)}`,
            })
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, c.cashierShiftId), (0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, c.id)));
        }
        const nextPaid = (0, helpers_1.round2)((0, helpers_1.toNum)(ord.paid_amount, 0) + paySum);
        const nextDue = Math.max(0, (0, helpers_1.round2)(currentDue - paySum));
        const nextStatus = nextDue === 0 ? "paid" : "partial";
        await tx
            .update(schema_1.orders)
            .set({
            paid_amount: (0, helpers_1.toDecimalStr)(nextPaid, 2),
            due_amount: (0, helpers_1.toDecimalStr)(nextDue, 2),
            payment_status: nextStatus,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.orders.id, ord.id));
        // Allocate payment FIFO across pending/partial installment schedule rows
        const instRows = await tx
            .select()
            .from(schema_1.orderInstallments)
            .where((0, drizzle_orm_1.eq)(schema_1.orderInstallments.order_id, ord.id))
            .orderBy(schema_1.orderInstallments.month_number);
        let remaining = paySum;
        for (const inst of instRows) {
            if (remaining <= 0)
                break;
            if (inst.status === "paid")
                continue;
            const instDue = (0, helpers_1.round2)((0, helpers_1.toNum)(inst.amount, 0) - (0, helpers_1.toNum)(inst.paid_amount, 0));
            if (instDue <= 0)
                continue;
            const apply = Math.min(remaining, instDue);
            const newInstPaid = (0, helpers_1.round2)((0, helpers_1.toNum)(inst.paid_amount, 0) + apply);
            const isNowPaid = newInstPaid >= (0, helpers_1.round2)((0, helpers_1.toNum)(inst.amount, 0)) - 0.005;
            await tx
                .update(schema_1.orderInstallments)
                .set({
                paid_amount: (0, helpers_1.toDecimalStr)(newInstPaid, 2),
                status: isNowPaid ? "paid" : "partial",
                paid_at: isNowPaid ? new Date() : null,
            })
                .where((0, drizzle_orm_1.eq)(schema_1.orderInstallments.id, inst.id));
            remaining = (0, helpers_1.round2)(remaining - apply);
        }
    });
    const [updated] = await db.select().from(schema_1.orders).where((0, drizzle_orm_1.eq)(schema_1.orders.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, { order: await (0, posOrders_1.formatPosOrder)(db, updated) }, 200);
}
