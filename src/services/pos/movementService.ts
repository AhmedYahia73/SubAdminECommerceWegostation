import { and, eq } from "drizzle-orm";
import type { Request } from "express";
import { stockMovements } from "../../models/schema";
import { toDecimalStr } from "./helpers";

export async function writeStockMovement(
  db: Request["db"],
  input: {
    productId: string;
    productValueId?: string | null;
    type: "sale" | "purchase" | "transfer" | "waste" | "adjustment" | "return";
    direction: "in" | "out" | null;
    quantity: number;
    unitPrice: number;
    total: number;
    reference: string;
    branchId?: string | null;
    warehouseId?: string | null;
    fromBranchId?: string | null;
    fromWarehouseId?: string | null;
    toBranchId?: string | null;
    toWarehouseId?: string | null;
    transferId?: string | null;
    partyType?: "customer" | "supplier" | null;
    partyId?: string | null;
    partyName?: string | null;
    note?: string | null;
    serials?: string[];
    sourceType: string;
    sourceId: string;
  }
): Promise<void> {
  await db.insert(stockMovements).values({
    product_id: input.productId,
    product_value_id: input.productValueId ?? null,
    type: input.type,
    direction: input.direction,
    quantity: toDecimalStr(Math.abs(input.quantity), 3),
    unit_price: toDecimalStr(Math.max(0, input.unitPrice), 2),
    total: toDecimalStr(Math.max(0, input.total), 2),
    reference: input.reference,
    branch_id: input.branchId ?? null,
    warehouse_id: input.warehouseId ?? null,
    from_branch_id: input.fromBranchId ?? null,
    from_warehouse_id: input.fromWarehouseId ?? null,
    to_branch_id: input.toBranchId ?? null,
    to_warehouse_id: input.toWarehouseId ?? null,
    transfer_id: input.transferId ?? null,
    party_type: input.partyType ?? null,
    party_id: input.partyId ?? null,
    party_name: input.partyName ?? null,
    note: input.note ?? null,
    serials: input.serials ?? [],
    source_type: input.sourceType,
    source_id: input.sourceId,
  });
}

export async function deleteStockMovementsBySource(
  db: Request["db"],
  sourceType: string,
  sourceId: string
): Promise<void> {
  await db
    .delete(stockMovements)
    .where(
      and(eq(stockMovements.source_type, sourceType), eq(stockMovements.source_id, sourceId))
    );
}
