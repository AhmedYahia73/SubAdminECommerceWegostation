"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getReturnableOrder = getReturnableOrder;
exports.createPosReturn = createPosReturn;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
const variantService_1 = require("../../services/pos/variantService");
const stockService_1 = require("../../services/pos/stockService");
const ledgerService_1 = require("../../services/pos/ledgerService");
const movementService_1 = require("../../services/pos/movementService");
async function getReturnableOrder(req, res) {
    const db = req.db;
    const { order_number } = req.params;
    const [ord] = await db
        .select()
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.order_number, order_number), (0, drizzle_orm_1.eq)(schema_1.orders.type, "pos")))
        .limit(1);
    if (!ord)
        throw new Errors_1.NotFound("POS order not found");
    const items = await db.select().from(schema_1.orderItems).where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, ord.id));
    const itemIds = items.map((i) => i.id);
    const prevReturned = itemIds.length > 0
        ? await db
            .select({
            orderItemId: schema_1.posReturnLines.order_item_id,
            returnedQty: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.posReturnLines.quantity}), 0)`,
        })
            .from(schema_1.posReturnLines)
            .where((0, drizzle_orm_1.inArray)(schema_1.posReturnLines.order_item_id, itemIds))
            .groupBy(schema_1.posReturnLines.order_item_id)
        : [];
    const retMap = new Map(prevReturned.map((r) => [r.orderItemId, (0, helpers_1.toNum)(r.returnedQty, 0)]));
    const prodIds = Array.from(new Set(items.map((i) => i.product_id).filter(Boolean)));
    const [{ byVariantId }, prodRows] = await Promise.all([
        (0, variantService_1.resolveVariantsByProductIds)(db, prodIds),
        prodIds.length > 0
            ? db
                .select({ id: schema_1.products.id, name: schema_1.products.name, has_serial: schema_1.products.has_serial })
                .from(schema_1.products)
                .where((0, drizzle_orm_1.inArray)(schema_1.products.id, prodIds))
            : Promise.resolve([]),
    ]);
    const prodMap = new Map(prodRows.map((p) => [p.id, p]));
    return (0, response_1.SuccessResponse)(res, {
        id: ord.id,
        order_number: ord.order_number,
        final_price: (0, helpers_1.toNum)(ord.final_price, 0),
        paidAmount: (0, helpers_1.toNum)(ord.paid_amount, 0),
        dueAmount: (0, helpers_1.toNum)(ord.due_amount, 0),
        paymentStatus: ord.payment_status,
        products: items.map((i) => {
            const retQty = retMap.get(i.id) ?? 0;
            const returnable = Math.max(0, (0, helpers_1.round2)(i.quantity - retQty));
            const p = i.product_id ? prodMap.get(i.product_id) : null;
            return {
                id: i.id,
                productId: i.product_id,
                name: p ? (0, helpers_1.extractLocalizedName)(p.name).name : "",
                hasSerial: p ? Boolean(p.has_serial) : false,
                quantity: i.quantity,
                returnedQuantity: retQty,
                returnableQuantity: returnable,
                final_price: (0, helpers_1.toNum)(i.final_price, 0),
                productValueId: i.product_value_id ?? null,
                attributes: i.product_value_id ? (byVariantId.get(i.product_value_id)?.attributes ?? []) : [],
                serials: [],
            };
        }),
    }, 200);
}
/**
 * Requires `isManager: true` (enforced via requirePosManager middleware).
 * Applies due-first refund protection: reduces order dueAmount first, and only refunds
 * from financialAccountId the excess capped at actually paidAmount.
 */
async function createPosReturn(req, res) {
    const db = req.db;
    const c = req.cashier;
    const { order_number, financialAccountId, lines } = req.body;
    const result = await db.transaction(async (rawTx) => {
        const tx = rawTx;
        const [ord] = await tx
            .select()
            .from(schema_1.orders)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.orders.order_number, order_number), (0, drizzle_orm_1.eq)(schema_1.orders.type, "pos")))
            .limit(1);
        if (!ord)
            throw new Errors_1.NotFound("POS order not found");
        const [posAcc] = await tx
            .select({ id: schema_1.pointOfSaleFinancialAccounts.id })
            .from(schema_1.pointOfSaleFinancialAccounts)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.point_of_sale_id, c.pointOfSaleId), (0, drizzle_orm_1.eq)(schema_1.pointOfSaleFinancialAccounts.financial_account_id, financialAccountId)))
            .limit(1);
        if (!posAcc) {
            throw new Errors_1.BadRequest("financialAccountId must belong to this point of sale");
        }
        const [acc] = await tx
            .select()
            .from(schema_1.financialAccounts)
            .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, financialAccountId))
            .limit(1);
        if (!acc || acc.status !== "active") {
            throw new Errors_1.BadRequest("Financial account must be active");
        }
        const items = await tx.select().from(schema_1.orderItems).where((0, drizzle_orm_1.eq)(schema_1.orderItems.order_id, ord.id));
        const itemMap = new Map(items.map((i) => [i.id, i]));
        const itemIds = items.map((i) => i.id);
        const prevReturned = itemIds.length > 0
            ? await tx
                .select({
                orderItemId: schema_1.posReturnLines.order_item_id,
                returnedQty: (0, drizzle_orm_1.sql) `COALESCE(SUM(${schema_1.posReturnLines.quantity}), 0)`,
            })
                .from(schema_1.posReturnLines)
                .where((0, drizzle_orm_1.inArray)(schema_1.posReturnLines.order_item_id, itemIds))
                .groupBy(schema_1.posReturnLines.order_item_id)
            : [];
        const retMap = new Map(prevReturned.map((r) => [r.orderItemId, (0, helpers_1.toNum)(r.returnedQty, 0)]));
        let totalReturnAmount = 0;
        const preparedLines = [];
        for (const reqLine of lines) {
            const oi = itemMap.get(reqLine.orderProductId);
            if (!oi || !oi.product_id)
                throw new Errors_1.BadRequest("Order line not found on this order");
            const alreadyRet = retMap.get(oi.id) ?? 0;
            const returnable = (0, helpers_1.round2)(oi.quantity - alreadyRet);
            const qty = (0, helpers_1.toNum)(reqLine.quantity, 0);
            if (qty <= 0 || qty > returnable) {
                throw new Errors_1.ConflictError("Return quantity exceeds returnable quantity");
            }
            const [prod] = await tx
                .select({ has_serial: schema_1.products.has_serial })
                .from(schema_1.products)
                .where((0, drizzle_orm_1.eq)(schema_1.products.id, oi.product_id))
                .limit(1);
            const hasSerial = Boolean(prod?.has_serial);
            const lineSerials = Array.isArray(reqLine.serials) ? reqLine.serials : [];
            (0, stockService_1.validateSerialList)(hasSerial, qty, lineSerials);
            const lineAmount = (0, helpers_1.round2)(((0, helpers_1.toNum)(oi.final_price, 0) / oi.quantity) * qty);
            totalReturnAmount = (0, helpers_1.round2)(totalReturnAmount + lineAmount);
            preparedLines.push({
                orderItem: oi,
                qty,
                lineAmount,
                serials: lineSerials,
                hasSerial,
            });
        }
        // Due-first refund protection
        const currentDue = (0, helpers_1.round2)((0, helpers_1.toNum)(ord.due_amount, 0));
        const currentPaid = (0, helpers_1.round2)((0, helpers_1.toNum)(ord.paid_amount, 0));
        const dueDeducted = (0, helpers_1.round2)(Math.min(totalReturnAmount, currentDue));
        const excessAfterDue = (0, helpers_1.round2)(totalReturnAmount - dueDeducted);
        const refundAmount = (0, helpers_1.round2)(Math.min(excessAfterDue, currentPaid));
        if (refundAmount > 0) {
            const nextAccBal = (0, helpers_1.round2)((0, helpers_1.toNum)(acc.balance, 0) - refundAmount);
            if (nextAccBal < 0) {
                throw new Errors_1.ConflictError("Insufficient financial account balance for refund");
            }
            await tx
                .update(schema_1.financialAccounts)
                .set({ balance: (0, helpers_1.toDecimalStr)(nextAccBal, 2) })
                .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, acc.id));
        }
        const returnId = (0, crypto_1.randomUUID)();
        await tx.insert(schema_1.posReturns).values({
            id: returnId,
            order_id: ord.id,
            order_number: ord.order_number,
            branch_id: c.branchId,
            point_of_sale_id: c.pointOfSaleId,
            cashier_id: c.id,
            cashier_shift_id: c.cashierShiftId,
            financial_account_id: acc.id,
            total_amount: (0, helpers_1.toDecimalStr)(totalReturnAmount, 2),
            refunded_amount: (0, helpers_1.toDecimalStr)(refundAmount, 2),
            due_deducted_amount: (0, helpers_1.toDecimalStr)(dueDeducted, 2),
        });
        const loc = { branchId: c.branchId, warehouseId: null };
        for (const pl of preparedLines) {
            await tx.insert(schema_1.posReturnLines).values({
                id: (0, crypto_1.randomUUID)(),
                return_id: returnId,
                order_item_id: pl.orderItem.id,
                product_id: pl.orderItem.product_id,
                product_value_id: pl.orderItem.product_value_id ?? null,
                quantity: (0, helpers_1.toDecimalStr)(pl.qty, 3),
                amount: (0, helpers_1.toDecimalStr)(pl.lineAmount, 2),
                serials: pl.serials,
            });
            if (pl.hasSerial) {
                await (0, stockService_1.addSerialsToLocation)(tx, loc, pl.orderItem.product_id, pl.orderItem.product_value_id ?? null, pl.serials);
            }
            await (0, stockService_1.adjustLocationStock)(tx, loc, pl.orderItem.product_id, pl.orderItem.product_value_id ?? null, pl.qty);
            await (0, movementService_1.writeStockMovement)(tx, {
                productId: pl.orderItem.product_id,
                productValueId: pl.orderItem.product_value_id ?? null,
                type: "return",
                direction: "in",
                quantity: pl.qty,
                unitPrice: pl.qty > 0 ? (0, helpers_1.round2)(pl.lineAmount / pl.qty) : 0,
                total: pl.lineAmount,
                reference: ord.order_number,
                branchId: c.branchId,
                partyType: ord.customer_id ? "customer" : null,
                partyId: ord.customer_id ?? null,
                partyName: ord.customer_name ?? null,
                serials: pl.serials,
                sourceType: "pos_return",
                sourceId: returnId,
            });
        }
        // Update order due/paid/status
        const nextDue = Math.max(0, (0, helpers_1.round2)(currentDue - dueDeducted));
        const nextPaid = Math.max(0, (0, helpers_1.round2)(currentPaid - refundAmount));
        const nextPayStatus = nextDue === 0 ? "paid" : nextPaid > 0 ? "partial" : "due";
        await tx
            .update(schema_1.orders)
            .set({
            due_amount: (0, helpers_1.toDecimalStr)(nextDue, 2),
            paid_amount: (0, helpers_1.toDecimalStr)(nextPaid, 2),
            payment_status: nextPayStatus,
        })
            .where((0, drizzle_orm_1.eq)(schema_1.orders.id, ord.id));
        // Also reduce unpaid installment rows if dueDeducted > 0
        if (dueDeducted > 0) {
            const instRows = await tx
                .select()
                .from(schema_1.orderInstallments)
                .where((0, drizzle_orm_1.eq)(schema_1.orderInstallments.order_id, ord.id))
                .orderBy(schema_1.orderInstallments.month_number);
            let remReduce = dueDeducted;
            for (const inst of [...instRows].reverse()) {
                if (remReduce <= 0)
                    break;
                if (inst.status === "paid")
                    continue;
                const unpaid = (0, helpers_1.round2)((0, helpers_1.toNum)(inst.amount, 0) - (0, helpers_1.toNum)(inst.paid_amount, 0));
                if (unpaid <= 0)
                    continue;
                const cut = Math.min(remReduce, unpaid);
                const newAmt = (0, helpers_1.round2)((0, helpers_1.toNum)(inst.amount, 0) - cut);
                const isPaidNow = newAmt <= (0, helpers_1.toNum)(inst.paid_amount, 0) + 0.005;
                await tx
                    .update(schema_1.orderInstallments)
                    .set({
                    amount: (0, helpers_1.toDecimalStr)(newAmt, 2),
                    status: isPaidNow ? "paid" : inst.status,
                    paid_at: isPaidNow ? new Date() : inst.paid_at,
                })
                    .where((0, drizzle_orm_1.eq)(schema_1.orderInstallments.id, inst.id));
                remReduce = (0, helpers_1.round2)(remReduce - cut);
            }
        }
        // Update shift returnsBalance (only for actual cash/account refund)
        if (refundAmount > 0) {
            await tx
                .update(schema_1.cashierShiftCashiers)
                .set({
                returns_balance: (0, drizzle_orm_1.sql) `${schema_1.cashierShiftCashiers.returns_balance} + ${(0, helpers_1.toDecimalStr)(refundAmount, 2)}`,
            })
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_shift_id, c.cashierShiftId), (0, drizzle_orm_1.eq)(schema_1.cashierShiftCashiers.cashier_id, c.id)));
            await tx
                .update(schema_1.cashierShifts)
                .set({
                returns_balance: (0, drizzle_orm_1.sql) `${schema_1.cashierShifts.returns_balance} + ${(0, helpers_1.toDecimalStr)(refundAmount, 2)}`,
            })
                .where((0, drizzle_orm_1.eq)(schema_1.cashierShifts.id, c.cashierShiftId));
        }
        await (0, ledgerService_1.writeLedgerEntry)(tx, {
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
    return (0, response_1.SuccessResponse)(res, result, 201);
}
