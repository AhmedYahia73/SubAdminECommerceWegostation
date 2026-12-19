import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import type { Request } from "express";
import {
  branches,
  productStock,
  purchaseLines,
  purchases,
  warehouseBranches,
  warehouses,
} from "../../models/schema";
import { round2, toNum } from "./helpers";

/**
 * Returns the connected branch IDs for a warehouse (all branches if `all_branches = true`).
 */
export async function getConnectedBranchIdsForWarehouse(
  db: Request["db"],
  warehouseId: string
): Promise<string[]> {
  const [wh] = await db
    .select({ all_branches: warehouses.all_branches })
    .from(warehouses)
    .where(eq(warehouses.id, warehouseId))
    .limit(1);

  if (!wh) return [];
  if (wh.all_branches) {
    const allBranches = await db.select({ id: branches.id }).from(branches);
    return allBranches.map((b) => b.id);
  }
  const links = await db
    .select({ branch_id: warehouseBranches.branch_id })
    .from(warehouseBranches)
    .where(eq(warehouseBranches.warehouse_id, warehouseId));
  return links.map((l) => l.branch_id);
}

/**
 * Returns the connected warehouse IDs for a branch.
 */
export async function getConnectedWarehouseIdsForBranch(
  db: Request["db"],
  branchId: string
): Promise<string[]> {
  const [allWh, explicitLinks] = await Promise.all([
    db.select({ id: warehouses.id }).from(warehouses).where(eq(warehouses.all_branches, true)),
    db
      .select({ warehouse_id: warehouseBranches.warehouse_id })
      .from(warehouseBranches)
      .where(eq(warehouseBranches.branch_id, branchId)),
  ]);
  return Array.from(
    new Set([...allWh.map((w) => w.id), ...explicitLinks.map((l) => l.warehouse_id)])
  );
}

/**
 * Calculates FIFO-style `averageCost` per Section 10:
 * - Warehouse scope: warehouse + connected branches (stock & latest purchases).
 * - Branch scope: branch + connected warehouse(s) (stock & latest purchases).
 * - Uses `coveredQty = min(totalStock, totalPurchasedQty)`.
 * - Unit cost per purchase line is `subtotal / quantity`.
 */
export async function calculateAverageCost(
  db: Request["db"],
  params: {
    locationType: "warehouse" | "branch";
    locationId: string;
    productId: string;
    productValueId: string | null;
  }
): Promise<number | null> {
  const { locationType, locationId, productId, productValueId } = params;

  const branchIds =
    locationType === "warehouse"
      ? await getConnectedBranchIdsForWarehouse(db, locationId)
      : [locationId];
  const warehouseIds =
    locationType === "warehouse"
      ? [locationId]
      : await getConnectedWarehouseIdsForBranch(db, locationId);

  const locationStockFilters = [];
  if (branchIds.length > 0) locationStockFilters.push(inArray(productStock.branch_id, branchIds));
  if (warehouseIds.length > 0) {
    locationStockFilters.push(inArray(productStock.warehouse_id, warehouseIds));
  }
  if (locationStockFilters.length === 0) return null;

  const stockRows = await db
    .select({ quantity: productStock.quantity })
    .from(productStock)
    .where(
      and(
        eq(productStock.product_id, productId),
        productValueId
          ? eq(productStock.product_value_id, productValueId)
          : isNull(productStock.product_value_id),
        or(...locationStockFilters)!
      )
    );

  const totalStock = stockRows.reduce((acc, r) => acc + Math.max(0, toNum(r.quantity, 0)), 0);
  if (totalStock <= 0) return null;

  const purchaseLocationFilters = [];
  if (branchIds.length > 0) purchaseLocationFilters.push(inArray(purchases.branch_id, branchIds));
  if (warehouseIds.length > 0) {
    purchaseLocationFilters.push(inArray(purchases.warehouse_id, warehouseIds));
  }

  const lineRows = await db
    .select({
      quantity: purchaseLines.quantity,
      subtotal: purchaseLines.subtotal,
      net_cost: purchaseLines.net_cost,
    })
    .from(purchaseLines)
    .innerJoin(purchases, eq(purchaseLines.purchase_id, purchases.id))
    .where(
      and(
        eq(purchaseLines.product_id, productId),
        productValueId
          ? eq(purchaseLines.product_value_id, productValueId)
          : isNull(purchaseLines.product_value_id),
        or(...purchaseLocationFilters)!
      )
    )
    .orderBy(desc(purchaseLines.createdAt), desc(purchaseLines.id));

  if (lineRows.length === 0) return null;

  let remaining = totalStock;
  let coveredQty = 0;
  let totalCost = 0;

  for (const line of lineRows) {
    if (remaining <= 0) break;
    const qty = toNum(line.quantity, 0);
    if (qty <= 0) continue;
    const unitCost = toNum(line.subtotal, 0) / qty;
    const taken = Math.min(remaining, qty);
    totalCost += taken * unitCost;
    coveredQty += taken;
    remaining -= taken;
  }

  if (coveredQty <= 0) return null;
  return round2(totalCost / coveredQty);
}

/**
 * Recomputes `last_cost` at a single location from the latest remaining `purchase_line`.
 */
export async function recomputeLastCost(
  db: Request["db"],
  params: {
    branchId: string | null;
    warehouseId: string | null;
    productId: string;
    productValueId: string | null;
  }
): Promise<number | null> {
  const { branchId, warehouseId, productId, productValueId } = params;
  const [latest] = await db
    .select({ net_cost: purchaseLines.net_cost })
    .from(purchaseLines)
    .innerJoin(purchases, eq(purchaseLines.purchase_id, purchases.id))
    .where(
      and(
        eq(purchaseLines.product_id, productId),
        productValueId
          ? eq(purchaseLines.product_value_id, productValueId)
          : isNull(purchaseLines.product_value_id),
        branchId ? eq(purchases.branch_id, branchId) : eq(purchases.warehouse_id, warehouseId!)
      )
    )
    .orderBy(desc(purchaseLines.createdAt), desc(purchaseLines.id))
    .limit(1);

  return latest ? round2(toNum(latest.net_cost, 0)) : null;
}
