"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ledgerEntries = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const products_1 = require("./products");
exports.ledgerEntries = (0, mysql_core_1.mysqlTable)("ledger_entry", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    date: (0, mysql_core_1.date)("date").notNull(),
    transaction_type: (0, mysql_core_1.mysqlEnum)("transaction_type", [
        "purchase",
        "sale",
        "expense",
        "waste",
        "adjustment",
    ]).notNull(),
    action_type: (0, mysql_core_1.mysqlEnum)("action_type", ["debit", "credit"]).notNull(),
    amount: (0, mysql_core_1.decimal)("amount", { precision: 14, scale: 2 }).notNull(),
    reference: (0, mysql_core_1.varchar)("reference", { length: 100 }).notNull(),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 }).references(() => products_1.products.id, {
        onDelete: "set null",
    }),
    product_name: (0, mysql_core_1.varchar)("product_name", { length: 255 }),
    source_type: (0, mysql_core_1.varchar)("source_type", { length: 50 }).notNull(),
    source_id: (0, mysql_core_1.char)("source_id", { length: 36 }).notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
}, (table) => ({
    idxSource: (0, mysql_core_1.index)("idx_ledger_entry_source").on(table.source_type, table.source_id),
    idxDateType: (0, mysql_core_1.index)("idx_ledger_entry_date_type").on(table.date, table.transaction_type),
}));
