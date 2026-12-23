"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cashierShiftCashiers = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const cashierShifts_1 = require("./cashierShifts");
const cashiers_1 = require("./cashiers");
exports.cashierShiftCashiers = (0, mysql_core_1.mysqlTable)("cashier_shift_cashier", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    cashier_shift_id: (0, mysql_core_1.char)("cashier_shift_id", { length: 36 })
        .notNull()
        .references(() => cashierShifts_1.cashierShifts.id, { onDelete: "cascade" }),
    cashier_id: (0, mysql_core_1.char)("cashier_id", { length: 36 })
        .notNull()
        .references(() => cashiers_1.cashiers.id, { onDelete: "restrict" }),
    cashier_name: (0, mysql_core_1.varchar)("cashier_name", { length: 255 }).notNull(),
    joined_at: (0, mysql_core_1.datetime)("joined_at").notNull(),
    left_at: (0, mysql_core_1.datetime)("left_at"),
    starting_balance: (0, mysql_core_1.decimal)("starting_balance", { precision: 14, scale: 2 })
        .default("0.00")
        .notNull(),
    cash_sales: (0, mysql_core_1.decimal)("cash_sales", { precision: 14, scale: 2 }).default("0.00").notNull(),
    returns_balance: (0, mysql_core_1.decimal)("returns_balance", { precision: 14, scale: 2 })
        .default("0.00")
        .notNull(),
    expenses_balance: (0, mysql_core_1.decimal)("expenses_balance", { precision: 14, scale: 2 })
        .default("0.00")
        .notNull(),
    balance: (0, mysql_core_1.decimal)("balance", { precision: 14, scale: 2 }),
    cash_collected: (0, mysql_core_1.decimal)("cash_collected", { precision: 14, scale: 2 }),
    cash_gap: (0, mysql_core_1.decimal)("cash_gap", { precision: 14, scale: 2 }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
}, (table) => ({
    uniqShiftCashier: (0, mysql_core_1.uniqueIndex)("uq_cashier_shift_cashier").on(table.cashier_shift_id, table.cashier_id),
}));
