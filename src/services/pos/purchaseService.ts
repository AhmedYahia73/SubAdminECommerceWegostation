import { randomUUID } from "crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { Request } from "express";
import {
  branches,
  financialAccounts,
  products,
  productSerials,
  purchaseLines,
  purchasePayments,
  purchases,
  suppliers,
  warehouses,
} from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { recomputeLastCost } from "./costService";
import {
  extractLocalizedName,
  generateNumericReference,
  round2,
  round3,
  toDecimalStr,
  toNum,
} from "./helpers";
import { deleteLedgerEntriesBySource, writeLedgerEntry } from "./ledgerService";
import { deleteStockMovementsBySource, writeStockMovement } from "./movementService";
import {
  addSerialsOnPurchase,
  adjustStockQuantity,
  assertSerialsAtLocation,
  moveSerials,
  validateSerialsInput,
} from "./stockService";
import { resolveVariantsByProductIds, validateProductVariant } from "./variantService";

export interface PurchaseLineInput {
  productId: string;
  productValueId?: string | null;
  expiryDate?: string | null;
  quantity: number;
  serials?: string[];
  cost: number;
  discount?: number;
  tax?: number;
}

export interface PurchasePaymentInput {
  financialAccountId: string;
  amount: number;
  date: string;
}

export interface CreatePurchaseParams {
  warehouseId: string | null;
  branchId: string | null;
  supplierId: string;
  paymentType: "full" | "partial" | "later";
  generalTaxRate?: number | null;
  generalDiscount?: number;
  shippingCost?: number;
  payments: PurchasePaymentInput[];
  lines: PurchaseLineInput[];
  receiptImage?: string | null;
  note?: string | null;
  source?: "dashboard" | "stocking";
  stockingId?: string | null;
  fixedId?: string;
  fixedReference?: string;
}

export async function createPurchaseRecord(db: Request["db"], input: CreatePurchaseParams) {
  const hasWh = Boolean(input.warehouseId);
  const hasBr = Boolean(input.branchId);
  if ((hasWh && hasBr) || (!hasWh && !hasBr)) {
    throw new BadRequest("Exactly one of warehouseId and branchId must be set");
  }

  if (input.warehouseId) {
    const [wh] = await db
      .select()
      .from(warehouses)
      .where(eq(warehouses.id, input.warehouseId))
      .limit(1);
    if (!wh || wh.status !== "active") throw new BadRequest("Warehouse must exist and be active");
  }
  if (input.branchId) {
    const [br] = await db
      .select()
      .from(branches)
      .where(eq(branches.id, input.branchId))
      .limit(1);
    if (!br || br.status !== "active") throw new BadRequest("Branch must exist and be active");
  }

  const [supplier] = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.id, input.supplierId))
    .limit(1);
  if (!supplier) throw new BadRequest("Supplier not found");

  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new BadRequest("At least one purchase line is required");
  }

  const preparedLines: Array<{
    productId: string;
    productName: string;
    productValueId: string | null;
    expiryDate: string | null;
    quantity: number;
    serials: string[];
    cost: number;
    discount: number;
    tax: number;
    netCost: number;
    subtotal: number;
  }> = [];

  for (const raw of input.lines) {
    const [prod] = await db
      .select()
      .from(products)
      .where(eq(products.id, raw.productId))
      .limit(1);
    if (!prod) throw new BadRequest(`Product ${raw.productId} not found`);

    const pvId = await validateProductVariant(db, prod.id, raw.productValueId ?? null);
    const qty = round3(toNum(raw.quantity, 0));
    if (qty <= 0) throw new BadRequest("Line quantity must be greater than 0");
    const cost = round2(toNum(raw.cost, 0));
    const discount = round2(toNum(raw.discount, 0));
    const tax = round2(toNum(raw.tax, 0));
    if (discount > cost) throw new BadRequest("Line discount cannot be greater than cost");
    const serials = validateSerialsInput(Boolean(prod.has_serial), qty, raw.serials);
    const netCost = round2(cost - discount + tax);
    const subtotal = round2(netCost * qty);
    const pName = extractLocalizedName(prod.name).name;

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

  const itemsTotal = round2(preparedLines.reduce((sum, l) => sum + l.subtotal, 0));
  const generalDiscount = round2(toNum(input.generalDiscount, 0));
  if (generalDiscount > itemsTotal) {
    throw new BadRequest("generalDiscount cannot be greater than itemsTotal");
  }
  const generalTaxRate =
    input.generalTaxRate !== undefined && input.generalTaxRate !== null
      ? toNum(input.generalTaxRate, 0)
      : null;
  const generalTaxAmount =
    generalTaxRate === null
      ? 0
      : round2(((itemsTotal - generalDiscount) * generalTaxRate) / 100);
  const shippingCost = round2(toNum(input.shippingCost, 0));
  const grandTotal = round2(itemsTotal - generalDiscount + generalTaxAmount + shippingCost);

  const payments = input.payments ?? [];
  const accountIds = payments.map((p) => p.financialAccountId);
  if (new Set(accountIds).size !== accountIds.length) {
    throw new BadRequest("Duplicate financialAccountId in purchase payments");
  }
  const paidAmount = round2(payments.reduce((sum, p) => sum + round2(toNum(p.amount, 0)), 0));

  if (input.paymentType === "full") {
    if (payments.length === 0 || paidAmount !== grandTotal) {
      throw new BadRequest("For full payment, payment sum must equal grandTotal");
    }
  } else if (input.paymentType === "partial") {
    if (paidAmount <= 0 || paidAmount >= grandTotal) {
      throw new BadRequest("For partial payment, payment sum must be > 0 and < grandTotal");
    }
  } else if (input.paymentType === "later") {
    if (payments.length > 0) {
      throw new BadRequest("For later payment, payments must be []");
    }
  }

  // Validate financial accounts and balances before writing
  const accMap = new Map<string, typeof financialAccounts.$inferSelect>();
  if (accountIds.length > 0) {
    const accRows = await db
      .select()
      .from(financialAccounts)
      .where(inArray(financialAccounts.id, accountIds));
    for (const a of accRows) accMap.set(a.id, a);
    for (const p of payments) {
      const acc = accMap.get(p.financialAccountId);
      if (!acc || acc.status !== "active") {
        throw new BadRequest("Every payment financial account must exist and be active");
      }
      if (round2(toNum(acc.balance, 0) - round2(toNum(p.amount, 0))) < 0) {
        throw new ConflictError(`Insufficient balance in financial account "${acc.name}"`);
      }
    }
  }

  const purchaseId = input.fixedId || randomUUID();
  const reference = input.fixedReference || generateNumericReference();

  await db.insert(purchases).values({
    id: purchaseId,
    reference,
    branch_id: input.branchId,
    warehouse_id: input.warehouseId,
    supplier_id: input.supplierId,
    payment_type: input.paymentType,
    general_tax_rate: generalTaxRate === null ? null : toDecimalStr(generalTaxRate, 2),
    general_discount: toDecimalStr(generalDiscount, 2),
    shipping_cost: toDecimalStr(shippingCost, 2),
    items_total: toDecimalStr(itemsTotal, 2),
    general_tax_amount: toDecimalStr(generalTaxAmount, 2),
    grand_total: toDecimalStr(grandTotal, 2),
    paid_amount: toDecimalStr(paidAmount, 2),
    receipt_image: input.receiptImage ?? null,
    note: input.note ?? null,
    source: input.source ?? "dashboard",
    stocking_id: input.stockingId ?? null,
  });

  const createdLineIds: string[] = [];
  for (const line of preparedLines) {
    const lineId = randomUUID();
    createdLineIds.push(lineId);
    await db.insert(purchaseLines).values({
      id: lineId,
      purchase_id: purchaseId,
      product_id: line.productId,
      product_value_id: line.productValueId,
      expiry_date: line.expiryDate as any,
      quantity: toDecimalStr(line.quantity, 3),
      cost: toDecimalStr(line.cost, 2),
      discount: toDecimalStr(line.discount, 2),
      tax: toDecimalStr(line.tax, 2),
      net_cost: toDecimalStr(line.netCost, 2),
      subtotal: toDecimalStr(line.subtotal, 2),
      serials: line.serials,
    });

    await adjustStockQuantity(db, {
      productId: line.productId,
      productValueId: line.productValueId,
      branchId: input.branchId,
      warehouseId: input.warehouseId,
      delta: line.quantity,
      lastCost: line.netCost,
    });

    await addSerialsOnPurchase(db, {
      productId: line.productId,
      productValueId: line.productValueId,
      branchId: input.branchId,
      warehouseId: input.warehouseId,
      purchaseLineId: lineId,
      serials: line.serials,
    });

    await writeLedgerEntry(db, {
      transactionType: "purchase",
      actionType: "debit",
      amount: line.subtotal,
      reference,
      productId: line.productId,
      productName: line.productName,
      sourceType: "purchase",
      sourceId: purchaseId,
    });

    await writeStockMovement(db, {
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
    const amt = round2(toNum(p.amount, 0));
    await db.insert(purchasePayments).values({
      id: randomUUID(),
      purchase_id: purchaseId,
      financial_account_id: p.financialAccountId,
      amount: toDecimalStr(amt, 2),
      date: p.date as any,
    });
    const acc = accMap.get(p.financialAccountId)!;
    await db
      .update(financialAccounts)
      .set({ balance: toDecimalStr(round2(toNum(acc.balance, 0) - amt), 2) })
      .where(eq(financialAccounts.id, acc.id));
  }

  await db
    .update(suppliers)
    .set({
      credit: toDecimalStr(round2(toNum(supplier.credit, 0) + grandTotal), 2),
      debit: toDecimalStr(round2(toNum(supplier.debit, 0) + paidAmount), 2),
    })
    .where(eq(suppliers.id, supplier.id));

  return { purchaseId, reference, lineIds: createdLineIds };
}

export async function reversePurchaseRecord(db: Request["db"], purchaseId: string) {
  const [purchase] = await db
    .select()
    .from(purchases)
    .where(eq(purchases.id, purchaseId))
    .limit(1);
  if (!purchase) throw new NotFound("Purchase not found");
  if (purchase.source === "stocking") {
    throw new BadRequest("Stocking purchases cannot be updated or deleted directly");
  }

  const lines = await db
    .select()
    .from(purchaseLines)
    .where(eq(purchaseLines.purchase_id, purchaseId));
  const payments = await db
    .select()
    .from(purchasePayments)
    .where(eq(purchasePayments.purchase_id, purchaseId));

  // Verify serials can be reversed
  for (const line of lines) {
    const serialList = Array.isArray(line.serials) ? line.serials : [];
    if (serialList.length > 0) {
      await assertSerialsAtLocation(db, {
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
    await adjustStockQuantity(db, {
      productId: line.product_id,
      productValueId: line.product_value_id ?? null,
      branchId: purchase.branch_id ?? null,
      warehouseId: purchase.warehouse_id ?? null,
      delta: -toNum(line.quantity, 0),
    });
    const serialList = Array.isArray(line.serials) ? line.serials : [];
    if (serialList.length > 0) {
      await db
        .delete(productSerials)
        .where(
          and(
            eq(productSerials.product_id, line.product_id),
            inArray(productSerials.serial, serialList)
          )
        );
    }
  }

  // Restore account balances
  for (const p of payments) {
    const [acc] = await db
      .select()
      .from(financialAccounts)
      .where(eq(financialAccounts.id, p.financial_account_id))
      .limit(1);
    if (acc) {
      await db
        .update(financialAccounts)
        .set({ balance: toDecimalStr(round2(toNum(acc.balance, 0) + toNum(p.amount, 0)), 2) })
        .where(eq(financialAccounts.id, acc.id));
    }
  }

  // Reverse supplier credit/debit
  const [supplier] = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.id, purchase.supplier_id))
    .limit(1);
  if (supplier) {
    await db
      .update(suppliers)
      .set({
        credit: toDecimalStr(
          Math.max(0, round2(toNum(supplier.credit, 0) - toNum(purchase.grand_total, 0))),
          2
        ),
        debit: toDecimalStr(
          Math.max(0, round2(toNum(supplier.debit, 0) - toNum(purchase.paid_amount, 0))),
          2
        ),
      })
      .where(eq(suppliers.id, supplier.id));
  }

  await deleteLedgerEntriesBySource(db, "purchase", purchaseId);
  await deleteStockMovementsBySource(db, "purchase", purchaseId);
  await db.delete(purchasePayments).where(eq(purchasePayments.purchase_id, purchaseId));
  await db.delete(purchaseLines).where(eq(purchaseLines.purchase_id, purchaseId));
  await db.delete(purchases).where(eq(purchases.id, purchaseId));

  // Recompute last_cost at location for affected product/variants
  for (const line of lines) {
    const newLast = await recomputeLastCost(db, {
      branchId: purchase.branch_id ?? null,
      warehouseId: purchase.warehouse_id ?? null,
      productId: line.product_id,
      productValueId: line.product_value_id ?? null,
    });
    await adjustStockQuantity(db, {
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

export async function formatPurchase(db: Request["db"], row: typeof purchases.$inferSelect) {
  const [lines, payments, [supplier]] = await Promise.all([
    db.select().from(purchaseLines).where(eq(purchaseLines.purchase_id, row.id)),
    db.select().from(purchasePayments).where(eq(purchasePayments.purchase_id, row.id)),
    db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers).where(eq(suppliers.id, row.supplier_id)).limit(1),
  ]);

  const productIds = Array.from(new Set(lines.map((l) => l.product_id)));
  const [{ byVariantId }, prodRows] = await Promise.all([
    resolveVariantsByProductIds(db, productIds),
    productIds.length > 0
      ? db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, productIds))
      : Promise.resolve([]),
  ]);
  const prodMap = new Map(prodRows.map((p) => [p.id, extractLocalizedName(p.name).name]));

  return {
    id: row.id,
    reference: row.reference,
    warehouseId: row.warehouse_id ?? null,
    branchId: row.branch_id ?? null,
    supplierId: row.supplier_id,
    supplierName: supplier?.name ?? null,
    paymentType: row.payment_type,
    generalTaxRate: row.general_tax_rate !== null ? toNum(row.general_tax_rate) : null,
    generalDiscount: toNum(row.general_discount, 0),
    shippingCost: toNum(row.shipping_cost, 0),
    itemsTotal: toNum(row.items_total, 0),
    generalTaxAmount: toNum(row.general_tax_amount, 0),
    grandTotal: toNum(row.grand_total, 0),
    paidAmount: toNum(row.paid_amount, 0),
    receiptImage: row.receipt_image ?? null,
    note: row.note ?? null,
    source: row.source,
    stockingId: row.stocking_id ?? null,
    payments: payments.map((p) => ({
      financialAccountId: p.financial_account_id,
      amount: toNum(p.amount, 0),
      date: p.date,
    })),
    lines: lines.map((l) => ({
      id: l.id,
      productId: l.product_id,
      productName: prodMap.get(l.product_id) ?? "",
      productValueId: l.product_value_id ?? null,
      attributes: l.product_value_id ? (byVariantId.get(l.product_value_id)?.attributes ?? []) : [],
      expiryDate: l.expiry_date ?? null,
      quantity: toNum(l.quantity, 0),
      serials: Array.isArray(l.serials) ? l.serials : [],
      cost: toNum(l.cost, 0),
      discount: toNum(l.discount, 0),
      tax: toNum(l.tax, 0),
      netCost: toNum(l.net_cost, 0),
      subtotal: toNum(l.subtotal, 0),
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
