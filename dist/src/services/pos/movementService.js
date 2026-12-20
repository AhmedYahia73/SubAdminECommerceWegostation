"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeStockMovement = writeStockMovement;
exports.deleteStockMovementsBySource = deleteStockMovementsBySource;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const helpers_1 = require("./helpers");
async function writeStockMovement(db, input) {
    await db.insert(schema_1.stockMovements).values({
        product_id: input.productId,
        product_value_id: input.productValueId ?? null,
        type: input.type,
        direction: input.direction,
        quantity: (0, helpers_1.toDecimalStr)(Math.abs(input.quantity), 3),
        unit_price: (0, helpers_1.toDecimalStr)(Math.max(0, input.unitPrice), 2),
        total: (0, helpers_1.toDecimalStr)(Math.max(0, input.total), 2),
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
async function deleteStockMovementsBySource(db, sourceType, sourceId) {
    await db
        .delete(schema_1.stockMovements)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.stockMovements.source_type, sourceType), (0, drizzle_orm_1.eq)(schema_1.stockMovements.source_id, sourceId)));
}
