"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPurchaseRecord = createPurchaseRecord;
exports.reversePurchaseRecord = reversePurchaseRecord;
exports.formatPurchase = formatPurchase;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const costService_1 = require("./costService");
const helpers_1 = require("./helpers");
const ledgerService_1 = require("./ledgerService");
const movementService_1 = require("./movementService");
const stockService_1 = require("./stockService");
const variantService_1 = require("./variantService");
async function createPurchaseRecord(db, input) {
    const hasWh = Boolean(input.warehouseId);
    const hasBr = Boolean(input.branchId);
    if ((hasWh && hasBr) || (!hasWh && !hasBr)) {
        throw new Errors_1.BadRequest("Exactly one of warehouseId and branchId must be set");
    }
    if (input.warehouseId) {
        const [wh] = await db
            .select()
            .from(schema_1.warehouses)
            .where((0, drizzle_orm_1.eq)(schema_1.warehouses.id, input.warehouseId))
            .limit(1);
        if (!wh || wh.status !== "active")
            throw new Errors_1.BadRequest("Warehouse must exist and be active");
    }
    if (input.branchId) {
        const [br] = await db
            .select()
            .from(schema_1.branches)
            .where((0, drizzle_orm_1.eq)(schema_1.branches.id, input.branchId))
            .limit(1);
        if (!br || br.status !== "active")
            throw new Errors_1.BadRequest("Branch must exist and be active");
    }
    const [supplier] = await db
        .select()
        .from(schema_1.suppliers)
        .where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, input.supplierId))
        .limit(1);
    if (!supplier)
        throw new Errors_1.BadRequest("Supplier not found");
    if (!Array.isArray(input.lines) || input.lines.length === 0) {
        throw new Errors_1.BadRequest("At least one purchase line is required");
    }
    const preparedLines = [];
    for (const raw of input.lines) {
        const [prod] = await db
            .select()
            .from(schema_1.products)
            .where((0, drizzle_orm_1.eq)(schema_1.products.id, raw.productId))
            .limit(1);
        if (!prod)
            throw new Errors_1.BadRequest(`Product ${raw.productId} not found`);
        const pvId = await (0, variantService_1.validateProductVariant)(db, prod.id, raw.productValueId ?? null);
        const qty = (0, helpers_1.round3)((0, helpers_1.toNum)(raw.quantity, 0));
        if (qty <= 0)
            throw new Errors_1.BadRequest("Line quantity must be greater than 0");
        const cost = (0, helpers_1.round2)((0, helpers_1.toNum)(raw.cost, 0));
        const discount = (0, helpers_1.round2)((0, helpers_1.toNum)(raw.discount, 0));
        const tax = (0, helpers_1.round2)((0, helpers_1.toNum)(raw.tax, 0));
        if (discount > cost)
            throw new Errors_1.BadRequest("Line discount cannot be greater than cost");
        const serials = (0, stockService_1.validateSerialsInput)(Boolean(prod.has_serial), qty, raw.serials);
        const netCost = (0, helpers_1.round2)(cost - discount + tax);
        const subtotal = (0, helpers_1.round2)(netCost * qty);
        const pName = (0, helpers_1.extractLocalizedName)(prod.name).name;
        preparedLines.push({
            productId: prod.id,
            productName: pName,
            productValueId: pvId,
            expiryDate: raw.expiryDate ?? null,
            quantity: qty,
            serials,
            cost,
            discount,
            tax,
            netCost,
            subtotal,
        });
    }
    const itemsTotal = (0, helpers_1.round2)(preparedLines.reduce((sum, l) => sum + l.subtotal, 0));
    const generalDiscount = (0, helpers_1.round2)((0, helpers_1.toNum)(input.generalDiscount, 0));
    if (generalDiscount > itemsTotal) {
        throw new Errors_1.BadRequest("generalDiscount cannot be greater than itemsTotal");
    }
    const generalTaxRate = input.generalTaxRate !== undefined && input.generalTaxRate !== null
        ? (0, helpers_1.toNum)(input.generalTaxRate, 0)
        : null;
    const generalTaxAmount = generalTaxRate === null
        ? 0
        : (0, helpers_1.round2)(((itemsTotal - generalDiscount) * generalTaxRate) / 100);
    const shippingCost = (0, helpers_1.round2)((0, helpers_1.toNum)(input.shippingCost, 0));
    const grandTotal = (0, helpers_1.round2)(itemsTotal - generalDiscount + generalTaxAmount + shippingCost);
    const payments = input.payments ?? [];
    const accountIds = payments.map((p) => p.financialAccountId);
    if (new Set(accountIds).size !== accountIds.length) {
        throw new Errors_1.BadRequest("Duplicate financialAccountId in purchase payments");
    }
    const paidAmount = (0, helpers_1.round2)(payments.reduce((sum, p) => sum + (0, helpers_1.round2)((0, helpers_1.toNum)(p.amount, 0)), 0));
    if (input.paymentType === "full") {
        if (payments.length === 0 || paidAmount !== grandTotal) {
            throw new Errors_1.BadRequest("For full payment, payment sum must equal grandTotal");
        }
    }
    else if (input.paymentType === "partial") {
        if (paidAmount <= 0 || paidAmount >= grandTotal) {
            throw new Errors_1.BadRequest("For partial payment, payment sum must be > 0 and < grandTotal");
        }
    }
    else if (input.paymentType === "later") {
        if (payments.length > 0) {
            throw new Errors_1.BadRequest("For later payment, payments must be []");
        }
    }
    // Validate financial accounts and balances before writing
    const accMap = new Map();
    if (accountIds.length > 0) {
        const accRows = await db
            .select()
            .from(schema_1.financialAccounts)
            .where((0, drizzle_orm_1.inArray)(schema_1.financialAccounts.id, accountIds));
        for (const a of accRows)
            accMap.set(a.id, a);
        for (const p of payments) {
            const acc = accMap.get(p.financialAccountId);
            if (!acc || acc.status !== "active") {
                throw new Errors_1.BadRequest("Every payment financial account must exist and be active");
            }
            if ((0, helpers_1.round2)((0, helpers_1.toNum)(acc.balance, 0) - (0, helpers_1.round2)((0, helpers_1.toNum)(p.amount, 0))) < 0) {
                throw new Errors_1.ConflictError(`Insufficient balance in financial account "${acc.name}"`);
            }
        }
    }
    const purchaseId = input.fixedId || (0, crypto_1.randomUUID)();
    const reference = input.fixedReference || (0, helpers_1.generateNumericReference)();
    await db.insert(schema_1.purchases).values({
        id: purchaseId,
        reference,
        branch_id: input.branchId,
        warehouse_id: input.warehouseId,
        supplier_id: input.supplierId,
        payment_type: input.paymentType,
        general_tax_rate: generalTaxRate === null ? null : (0, helpers_1.toDecimalStr)(generalTaxRate, 2),
        general_discount: (0, helpers_1.toDecimalStr)(generalDiscount, 2),
        shipping_cost: (0, helpers_1.toDecimalStr)(shippingCost, 2),
        items_total: (0, helpers_1.toDecimalStr)(itemsTotal, 2),
        general_tax_amount: (0, helpers_1.toDecimalStr)(generalTaxAmount, 2),
        grand_total: (0, helpers_1.toDecimalStr)(grandTotal, 2),
        paid_amount: (0, helpers_1.toDecimalStr)(paidAmount, 2),
        receipt_image: input.receiptImage ?? null,
        note: input.note ?? null,
        source: input.source ?? "dashboard",
        stocking_id: input.stockingId ?? null,
    });
    const createdLineIds = [];
    for (const line of preparedLines) {
        const lineId = (0, crypto_1.randomUUID)();
        createdLineIds.push(lineId);
        await db.insert(schema_1.purchaseLines).values({
            id: lineId,
            purchase_id: purchaseId,
            product_id: line.productId,
            product_value_id: line.productValueId,
            expiry_date: line.expiryDate,
            quantity: (0, helpers_1.toDecimalStr)(line.quantity, 3),
            cost: (0, helpers_1.toDecimalStr)(line.cost, 2),
            discount: (0, helpers_1.toDecimalStr)(line.discount, 2),
            tax: (0, helpers_1.toDecimalStr)(line.tax, 2),
            net_cost: (0, helpers_1.toDecimalStr)(line.netCost, 2),
            subtotal: (0, helpers_1.toDecimalStr)(line.subtotal, 2),
            serials: line.serials,
        });
        await (0, stockService_1.adjustStockQuantity)(db, {
            productId: line.productId,
            productValueId: line.productValueId,
            branchId: input.branchId,
            warehouseId: input.warehouseId,
            delta: line.quantity,
            lastCost: line.netCost,
        });
        await (0, stockService_1.addSerialsOnPurchase)(db, {
            productId: line.productId,
            productValueId: line.productValueId,
            branchId: input.branchId,
            warehouseId: input.warehouseId,
            purchaseLineId: lineId,
            serials: line.serials,
        });
        await (0, ledgerService_1.writeLedgerEntry)(db, {
            transactionType: "purchase",
            actionType: "debit",
            amount: line.subtotal,
            reference,
            productId: line.productId,
            productName: line.productName,
            sourceType: "purchase",
            sourceId: purchaseId,
        });
        await (0, movementService_1.writeStockMovement)(db, {
            productId: line.productId,
            productValueId: line.productValueId,
            type: "purchase",
            direction: "in",
            quantity: line.quantity,
            unitPrice: line.netCost,
            total: line.subtotal,
            reference,
            branchId: input.branchId,
            warehouseId: input.warehouseId,
            partyType: "supplier",
            partyId: supplier.id,
            partyName: supplier.name,
            note: input.note ?? null,
            serials: line.serials,
            sourceType: "purchase",
            sourceId: purchaseId,
        });
    }
    for (const p of payments) {
        const amt = (0, helpers_1.round2)((0, helpers_1.toNum)(p.amount, 0));
        await db.insert(schema_1.purchasePayments).values({
            id: (0, crypto_1.randomUUID)(),
            purchase_id: purchaseId,
            financial_account_id: p.financialAccountId,
            amount: (0, helpers_1.toDecimalStr)(amt, 2),
            date: p.date,
        });
        const acc = accMap.get(p.financialAccountId);
        await db
            .update(schema_1.financialAccounts)
            .set({ balance: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)((0, helpers_1.toNum)(acc.balance, 0) - amt), 2) })
            .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, acc.id));
    }
    await db
        .update(schema_1.suppliers)
        .set({
        credit: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)((0, helpers_1.toNum)(supplier.credit, 0) + grandTotal), 2),
        debit: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)((0, helpers_1.toNum)(supplier.debit, 0) + paidAmount), 2),
    })
        .where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, supplier.id));
    return { purchaseId, reference, lineIds: createdLineIds };
}
async function reversePurchaseRecord(db, purchaseId) {
    const [purchase] = await db
        .select()
        .from(schema_1.purchases)
        .where((0, drizzle_orm_1.eq)(schema_1.purchases.id, purchaseId))
        .limit(1);
    if (!purchase)
        throw new Errors_1.NotFound("Purchase not found");
    if (purchase.source === "stocking") {
        throw new Errors_1.BadRequest("Stocking purchases cannot be updated or deleted directly");
    }
    const lines = await db
        .select()
        .from(schema_1.purchaseLines)
        .where((0, drizzle_orm_1.eq)(schema_1.purchaseLines.purchase_id, purchaseId));
    const payments = await db
        .select()
        .from(schema_1.purchasePayments)
        .where((0, drizzle_orm_1.eq)(schema_1.purchasePayments.purchase_id, purchaseId));
    // Verify serials can be reversed
    for (const line of lines) {
        const serialList = (0, helpers_1.parseJsonArray)(line.serials);
        if (serialList.length > 0) {
            await (0, stockService_1.assertSerialsAtLocation)(db, {
                productId: line.product_id,
                productValueId: line.product_value_id ?? null,
                branchId: purchase.branch_id ?? null,
                warehouseId: purchase.warehouse_id ?? null,
                serials: serialList,
            });
        }
    }
    // Reverse stock & serials
    for (const line of lines) {
        await (0, stockService_1.adjustStockQuantity)(db, {
            productId: line.product_id,
            productValueId: line.product_value_id ?? null,
            branchId: purchase.branch_id ?? null,
            warehouseId: purchase.warehouse_id ?? null,
            delta: -(0, helpers_1.toNum)(line.quantity, 0),
        });
        const serialList = (0, helpers_1.parseJsonArray)(line.serials);
        if (serialList.length > 0) {
            await db
                .delete(schema_1.productSerials)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.productSerials.product_id, line.product_id), (0, drizzle_orm_1.inArray)(schema_1.productSerials.serial, serialList)));
        }
    }
    // Restore account balances
    for (const p of payments) {
        const [acc] = await db
            .select()
            .from(schema_1.financialAccounts)
            .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, p.financial_account_id))
            .limit(1);
        if (acc) {
            await db
                .update(schema_1.financialAccounts)
                .set({ balance: (0, helpers_1.toDecimalStr)((0, helpers_1.round2)((0, helpers_1.toNum)(acc.balance, 0) + (0, helpers_1.toNum)(p.amount, 0)), 2) })
                .where((0, drizzle_orm_1.eq)(schema_1.financialAccounts.id, acc.id));
        }
    }
    // Reverse supplier credit/debit
    const [supplier] = await db
        .select()
        .from(schema_1.suppliers)
        .where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, purchase.supplier_id))
        .limit(1);
    if (supplier) {
        await db
            .update(schema_1.suppliers)
            .set({
            credit: (0, helpers_1.toDecimalStr)(Math.max(0, (0, helpers_1.round2)((0, helpers_1.toNum)(supplier.credit, 0) - (0, helpers_1.toNum)(purchase.grand_total, 0))), 2),
            debit: (0, helpers_1.toDecimalStr)(Math.max(0, (0, helpers_1.round2)((0, helpers_1.toNum)(supplier.debit, 0) - (0, helpers_1.toNum)(purchase.paid_amount, 0))), 2),
        })
            .where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, supplier.id));
    }
    await (0, ledgerService_1.deleteLedgerEntriesBySource)(db, "purchase", purchaseId);
    await (0, movementService_1.deleteStockMovementsBySource)(db, "purchase", purchaseId);
    await db.delete(schema_1.purchasePayments).where((0, drizzle_orm_1.eq)(schema_1.purchasePayments.purchase_id, purchaseId));
    await db.delete(schema_1.purchaseLines).where((0, drizzle_orm_1.eq)(schema_1.purchaseLines.purchase_id, purchaseId));
    await db.delete(schema_1.purchases).where((0, drizzle_orm_1.eq)(schema_1.purchases.id, purchaseId));
    // Recompute last_cost at location for affected product/variants
    for (const line of lines) {
        const newLast = await (0, costService_1.recomputeLastCost)(db, {
            branchId: purchase.branch_id ?? null,
            warehouseId: purchase.warehouse_id ?? null,
            productId: line.product_id,
            productValueId: line.product_value_id ?? null,
        });
        await (0, stockService_1.adjustStockQuantity)(db, {
            productId: line.product_id,
            productValueId: line.product_value_id ?? null,
            branchId: purchase.branch_id ?? null,
            warehouseId: purchase.warehouse_id ?? null,
            delta: 0,
            lastCost: newLast,
        });
    }
    return purchase;
}
async function formatPurchase(db, row) {
    const [lines, payments, [supplier]] = await Promise.all([
        db.select().from(schema_1.purchaseLines).where((0, drizzle_orm_1.eq)(schema_1.purchaseLines.purchase_id, row.id)),
        db.select().from(schema_1.purchasePayments).where((0, drizzle_orm_1.eq)(schema_1.purchasePayments.purchase_id, row.id)),
        db.select({ id: schema_1.suppliers.id, name: schema_1.suppliers.name }).from(schema_1.suppliers).where((0, drizzle_orm_1.eq)(schema_1.suppliers.id, row.supplier_id)).limit(1),
    ]);
    const productIds = Array.from(new Set(lines.map((l) => l.product_id)));
    const [{ byVariantId }, prodRows] = await Promise.all([
        (0, variantService_1.resolveVariantsByProductIds)(db, productIds),
        productIds.length > 0
            ? db.select({ id: schema_1.products.id, name: schema_1.products.name }).from(schema_1.products).where((0, drizzle_orm_1.inArray)(schema_1.products.id, productIds))
            : Promise.resolve([]),
    ]);
    const prodMap = new Map(prodRows.map((p) => [p.id, (0, helpers_1.extractLocalizedName)(p.name).name]));
    return {
        id: row.id,
        reference: row.reference,
        warehouseId: row.warehouse_id ?? null,
        branchId: row.branch_id ?? null,
        supplierId: row.supplier_id,
        supplierName: supplier?.name ?? null,
        paymentType: row.payment_type,
        generalTaxRate: row.general_tax_rate !== null ? (0, helpers_1.toNum)(row.general_tax_rate) : null,
        generalDiscount: (0, helpers_1.toNum)(row.general_discount, 0),
        shippingCost: (0, helpers_1.toNum)(row.shipping_cost, 0),
        itemsTotal: (0, helpers_1.toNum)(row.items_total, 0),
        generalTaxAmount: (0, helpers_1.toNum)(row.general_tax_amount, 0),
        grandTotal: (0, helpers_1.toNum)(row.grand_total, 0),
        paidAmount: (0, helpers_1.toNum)(row.paid_amount, 0),
        receiptImage: row.receipt_image ?? null,
        note: row.note ?? null,
        source: row.source,
        stockingId: row.stocking_id ?? null,
        payments: payments.map((p) => ({
            financialAccountId: p.financial_account_id,
            amount: (0, helpers_1.toNum)(p.amount, 0),
            date: p.date,
        })),
        lines: lines.map((l) => ({
            id: l.id,
            productId: l.product_id,
            productName: prodMap.get(l.product_id) ?? "",
            productValueId: l.product_value_id ?? null,
            attributes: l.product_value_id ? (byVariantId.get(l.product_value_id)?.attributes ?? []) : [],
            expiryDate: l.expiry_date ?? null,
            quantity: (0, helpers_1.toNum)(l.quantity, 0),
            serials: (0, helpers_1.parseJsonArray)(l.serials),
            cost: (0, helpers_1.toNum)(l.cost, 0),
            discount: (0, helpers_1.toNum)(l.discount, 0),
            tax: (0, helpers_1.toNum)(l.tax, 0),
            netCost: (0, helpers_1.toNum)(l.net_cost, 0),
            subtotal: (0, helpers_1.toNum)(l.subtotal, 0),
        })),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
