"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.orderInstallments = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const orders_1 = require("./orders");
exports.orderInstallments = (0, mysql_core_1.mysqlTable)("order_installment", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    order_id: (0, mysql_core_1.char)("order_id", { length: 36 })
        .notNull()
        .references(() => orders_1.orders.id, { onDelete: "cascade" }),
    month_number: (0, mysql_core_1.int)("month_number").notNull(),
    amount: (0, mysql_core_1.decimal)("amount", { precision: 14, scale: 2 }).notNull(),
    paid_amount: (0, mysql_core_1.decimal)("paid_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
    due_date: (0, mysql_core_1.date)("due_date", { mode: "string" }).notNull(),
    status: (0, mysql_core_1.mysqlEnum)("status", ["pending", "partial", "paid"]).default("pending").notNull(),
    paid_at: (0, mysql_core_1.datetime)("paid_at"),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
});
