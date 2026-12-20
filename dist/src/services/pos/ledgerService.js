"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeLedgerEntry = writeLedgerEntry;
exports.deleteLedgerEntriesBySource = deleteLedgerEntriesBySource;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const helpers_1 = require("./helpers");
async function writeLedgerEntry(db, entry) {
    await db.insert(schema_1.ledgerEntries).values({
        date: entry.date ? (0, helpers_1.toIsoDate)(entry.date) : (0, helpers_1.toIsoDate)(new Date()),
        transaction_type: entry.transactionType,
        action_type: entry.actionType,
        amount: (0, helpers_1.toDecimalStr)(Math.max(0, entry.amount), 2),
        reference: entry.reference,
        product_id: entry.productId ?? null,
        product_name: entry.productName ?? null,
        source_type: entry.sourceType,
        source_id: entry.sourceId,
    });
}
async function deleteLedgerEntriesBySource(db, sourceType, sourceId) {
    await db
        .delete(schema_1.ledgerEntries)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.ledgerEntries.source_type, sourceType), (0, drizzle_orm_1.eq)(schema_1.ledgerEntries.source_id, sourceId)));
}
