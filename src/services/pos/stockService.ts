import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Request } from "express";
import {
  branches,
  productSerials,
  productStock,
  warehouses,
} from "../../models/schema";
import { BadRequest, ConflictError } from "../../Errors";
import { round3, toDecimalStr, toNum } from "./helpers";
import { checkAndNotifyLowStock } from "./inventoryAlertService";

export interface StockLocation {
  branchId: string | null;
  warehouseId: string | null;
}

export async function getStockRow(
  db: Request["db"],
  productId: string,
  productValueId: string | null,
  loc: StockLocation
) {
  const [row] = await db
    .select()
    .from(productStock)
    .where(
      and(
        eq(productStock.product_id, productId),
        productValueId
          ? eq(productStock.product_value_id, productValueId)
          : isNull(productStock.product_value_id),
        loc.branchId
          ? eq(productStock.branch_id, loc.branchId)
          : eq(productStock.warehouse_id, loc.warehouseId!)
      )
    )
    .limit(1);
  return row ?? null;
}

/**
 * Recomputes denormalised `branch.stock` or `warehouse.stock` from `product_stock`.
 */
export async function syncLocationTotalStock(db: Request["db"], loc: StockLocation): Promise<void> {
  const rows = await db
    .select({
      quantity: productStock.quantity,
      showed_stock: productStock.showed_stock,
      hide_stock: productStock.hide_stock,
    })
    .from(productStock)
    .where(
      loc.branchId
        ? eq(productStock.branch_id, loc.branchId)
        : eq(productStock.warehouse_id, loc.warehouseId!)
    );

  const totalQty = round3(rows.reduce((sum, r) => sum + toNum(r.quantity, 0), 0));

  if (loc.branchId) {
    await db
      .update(branches)
      .set({ stock: toDecimalStr(totalQty, 3) })
      .where(eq(branches.id, loc.branchId));
  } else if (loc.warehouseId) {
    await db
      .update(warehouses)
      .set({ stock: toDecimalStr(totalQty, 3) })
      .where(eq(warehouses.id, loc.warehouseId));
  }
}

/**
 * Adjusts `product_stock.quantity` by `delta` (positive or negative).
 * Throws 409 Conflict if resulting quantity would go below 0.
 */
export async function adjustStockQuantity(
  db: Request["db"],
  params: {
    productId: string;
    productValueId: string | null;
    branchId: string | null;
    warehouseId: string | null;
    delta: number;
    lastCost?: number | null;
    subdomain?: string;
  }
): Promise<{ rowId: string; newQty: number }> {
  const { productId, productValueId, branchId, warehouseId, delta, lastCost } = params;
  const loc = { branchId, warehouseId };
  const existing = await getStockRow(db, productId, productValueId, loc);
  const currentQty = existing ? toNum(existing.quantity, 0) : 0;
  const newQty = round3(currentQty + delta);

  if (newQty < 0) {
    throw new ConflictError("Insufficient stock at the selected location");
  }

  let rowId: string;
  if (existing) {
    const updatePayload: Partial<typeof productStock.$inferInsert> = {
      quantity: toDecimalStr(newQty, 3),
    };
    if (lastCost !== undefined) {
      updatePayload.last_cost = lastCost === null ? null : toDecimalStr(lastCost, 2);
    }
    await db.update(productStock).set(updatePayload).where(eq(productStock.id, existing.id));
    rowId = existing.id;
  } else {
    await db.insert(productStock).values({
      product_id: productId,
      product_value_id: productValueId,
      branch_id: branchId,
      warehouse_id: warehouseId,
      quantity: toDecimalStr(newQty, 3),
      showed_stock: branchId ? "0.000" : null,
      hide_stock: branchId ? "0.000" : null,
      last_cost: lastCost !== undefined && lastCost !== null ? toDecimalStr(lastCost, 2) : null,
    });
    const created = await getStockRow(db, productId, productValueId, loc);
    rowId = created!.id;
  }

  await syncLocationTotalStock(db, loc);
  await checkAndNotifyLowStock(db, params.subdomain, {
    productId,
    productValueId,
    branchId,
    warehouseId,
    newQty,
  });
  return { rowId, newQty };
}

/**
 * Sets `product_stock.quantity` directly (used by stocking `edit`).
 */
export async function setStockQuantity(
  db: Request["db"],
  params: {
    productId: string;
    productValueId: string | null;
    branchId: string | null;
    warehouseId: string | null;
    quantity: number;
    subdomain?: string;
  }
): Promise<void> {
  const { productId, productValueId, branchId, warehouseId, quantity } = params;
  if (quantity < 0) {
    throw new BadRequest("Stock quantity cannot be negative");
  }
  const loc = { branchId, warehouseId };
  const existing = await getStockRow(db, productId, productValueId, loc);
  if (existing) {
    await db
      .update(productStock)
      .set({ quantity: toDecimalStr(quantity, 3) })
      .where(eq(productStock.id, existing.id));
  } else {
    await db.insert(productStock).values({
      product_id: productId,
      product_value_id: productValueId,
      branch_id: branchId,
      warehouse_id: warehouseId,
      quantity: toDecimalStr(quantity, 3),
      showed_stock: branchId ? "0.000" : null,
      hide_stock: branchId ? "0.000" : null,
    });
  }
  await syncLocationTotalStock(db, loc);
  await checkAndNotifyLowStock(db, params.subdomain, {
    productId,
    productValueId,
    branchId,
    warehouseId,
    newQty: quantity,
  });
}

/**
 * Validates `serials` array rules for a document line.
 */
export function validateSerialsInput(
  hasSerial: boolean,
  quantity: number,
  serialsInput: string[] | undefined
): string[] {
  const list = Array.isArray(serialsInput) ? serialsInput.map((s) => String(s).trim()) : [];
  if (!hasSerial) {
    if (list.length > 0) {
      throw new BadRequest("Serials must not be provided for products without hasSerial");
    }
    return [];
  }
  if (!Number.isInteger(quantity)) {
    throw new BadRequest("Quantity must be a whole number for serial products");
  }
  if (list.length !== quantity) {
    throw new BadRequest("The number of serials must equal quantity");
  }
  if (list.some((s) => !s)) {
    throw new BadRequest("Serial numbers cannot be empty");
  }
  if (new Set(list).size !== list.length) {
    throw new BadRequest("Duplicate serial numbers are not allowed in the same line");
  }
  return list;
}

export async function addSerialsOnPurchase(
  db: Request["db"],
  params: {
    productId: string;
    productValueId: string | null;
    branchId: string | null;
    warehouseId: string | null;
    purchaseLineId: string;
    serials: string[];
  }
): Promise<void> {
  if (params.serials.length === 0) return;
  const existingRows = await db
    .select()
    .from(productSerials)
    .where(
      and(
        eq(productSerials.product_id, params.productId),
        inArray(productSerials.serial, params.serials)
      )
    );
  const existingMap = new Map(existingRows.map((r) => [r.serial, r]));

  for (const s of params.serials) {
    const found = existingMap.get(s);
    if (found) {
      if (found.status === "in_stock") {
        throw new ConflictError(`Serial "${s}" is already in stock`);
      }
      await db
        .update(productSerials)
        .set({
          product_value_id: params.productValueId,
          branch_id: params.branchId,
          warehouse_id: params.warehouseId,
          status: "in_stock",
          purchase_line_id: params.purchaseLineId,
        })
        .where(eq(productSerials.id, found.id));
    } else {
      await db.insert(productSerials).values({
        product_id: params.productId,
        product_value_id: params.productValueId,
        serial: s,
        branch_id: params.branchId,
        warehouse_id: params.warehouseId,
        status: "in_stock",
        purchase_line_id: params.purchaseLineId,
      });
    }
  }
}

export async function assertSerialsAtLocation(
  db: Request["db"],
  params: {
    productId: string;
    productValueId: string | null;
    branchId: string | null;
    warehouseId: string | null;
    serials: string[];
  }
): Promise<void> {
  if (params.serials.length === 0) return;
  const rows = await db
    .select()
    .from(productSerials)
    .where(
      and(
        eq(productSerials.product_id, params.productId),
        inArray(productSerials.serial, params.serials)
      )
    );
  const bySerial = new Map(rows.map((r) => [r.serial, r]));
  for (const s of params.serials) {
    const row = bySerial.get(s);
    const sameLoc = params.branchId
      ? row?.branch_id === params.branchId
      : row?.warehouse_id === params.warehouseId;
    const sameVariant = (row?.product_value_id ?? null) === (params.productValueId ?? null);
    if (!row || row.status !== "in_stock" || !sameLoc || !sameVariant) {
      throw new ConflictError(`Serial "${s}" is not currently in stock at this location`);
    }
  }
}

export async function moveSerials(
  db: Request["db"],
  params: {
    productId: string;
    serials: string[];
    toBranchId: string | null;
    toWarehouseId: string | null;
    status?: "in_stock" | "sold" | "wasted";
  }
): Promise<void> {
  if (params.serials.length === 0) return;
  await db
    .update(productSerials)
    .set({
      branch_id: params.toBranchId,
      warehouse_id: params.toWarehouseId,
      status: params.status ?? "in_stock",
    })
    .where(
      and(
        eq(productSerials.product_id, params.productId),
        inArray(productSerials.serial, params.serials)
      )
    );
}
