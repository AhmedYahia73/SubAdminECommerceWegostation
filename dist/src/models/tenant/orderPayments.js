"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.orderPayments = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const orders_1 = require("./orders");
const financialAccounts_1 = require("./financialAccounts");
exports.orderPayments = (0, mysql_core_1.mysqlTable)("order_payment", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    order_id: (0, mysql_core_1.char)("order_id", { length: 36 })
        .notNull()
        .references(() => orders_1.orders.id, { onDelete: "cascade" }),
    financial_account_id: (0, mysql_core_1.char)("financial_account_id", { length: 36 })
        .notNull()
        .references(() => financialAccounts_1.financialAccounts.id, { onDelete: "restrict" }),
    method: (0, mysql_core_1.mysqlEnum)("method", ["cash", "visa"]).default("cash").notNull(),
    amount: (0, mysql_core_1.decimal)("amount", { precision: 14, scale: 2 }).notNull(),
    cashier_id: (0, mysql_core_1.char)("cashier_id", { length: 36 }),
    cashier_shift_id: (0, mysql_core_1.char)("cashier_shift_id", { length: 36 }),
    point_of_sale_id: (0, mysql_core_1.char)("point_of_sale_id", { length: 36 }),
    is_due_payment: (0, mysql_core_1.boolean)("is_due_payment").default(false).notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
});
