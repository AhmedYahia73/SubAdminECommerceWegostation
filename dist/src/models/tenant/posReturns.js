"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.posReturns = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const orders_1 = require("./orders");
const branches_1 = require("./branches");
const financialAccounts_1 = require("./financialAccounts");
exports.posReturns = (0, mysql_core_1.mysqlTable)("pos_return", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    order_id: (0, mysql_core_1.char)("order_id", { length: 36 })
        .notNull()
        .references(() => orders_1.orders.id, { onDelete: "restrict" }),
    order_number: (0, mysql_core_1.varchar)("order_number", { length: 50 }).notNull(),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 })
        .notNull()
        .references(() => branches_1.branches.id, { onDelete: "restrict" }),
    point_of_sale_id: (0, mysql_core_1.char)("point_of_sale_id", { length: 36 }).notNull(),
    cashier_id: (0, mysql_core_1.char)("cashier_id", { length: 36 }).notNull(),
    cashier_shift_id: (0, mysql_core_1.char)("cashier_shift_id", { length: 36 }).notNull(),
    financial_account_id: (0, mysql_core_1.char)("financial_account_id", { length: 36 })
        .notNull()
        .references(() => financialAccounts_1.financialAccounts.id, { onDelete: "restrict" }),
    total_amount: (0, mysql_core_1.decimal)("total_amount", { precision: 14, scale: 2 }).notNull(),
    refunded_amount: (0, mysql_core_1.decimal)("refunded_amount", { precision: 14, scale: 2 })
        .default("0.00")
        .notNull(),
    due_deducted_amount: (0, mysql_core_1.decimal)("due_deducted_amount", { precision: 14, scale: 2 })
        .default("0.00")
        .notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
});
