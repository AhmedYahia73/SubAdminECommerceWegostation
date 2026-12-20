"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.purchasePayments = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const purchases_1 = require("./purchases");
const financialAccounts_1 = require("./financialAccounts");
exports.purchasePayments = (0, mysql_core_1.mysqlTable)("purchase_payment", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    purchase_id: (0, mysql_core_1.char)("purchase_id", { length: 36 })
        .notNull()
        .references(() => purchases_1.purchases.id, { onDelete: "cascade" }),
    financial_account_id: (0, mysql_core_1.char)("financial_account_id", { length: 36 })
        .notNull()
        .references(() => financialAccounts_1.financialAccounts.id, { onDelete: "restrict" }),
    amount: (0, mysql_core_1.decimal)("amount", { precision: 14, scale: 2 }).notNull(),
    date: (0, mysql_core_1.date)("date").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
}, (table) => ({
    uniqPurchaseAccount: (0, mysql_core_1.uniqueIndex)("uq_purchase_payment_account").on(table.purchase_id, table.financial_account_id),
}));
