"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.expenses = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const expenseCategories_1 = require("./expenseCategories");
const pointsOfSale_1 = require("./pointsOfSale");
const cashierShifts_1 = require("./cashierShifts");
const cashiers_1 = require("./cashiers");
const financialAccounts_1 = require("./financialAccounts");
exports.expenses = (0, mysql_core_1.mysqlTable)("expense", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull(),
    name_ar: (0, mysql_core_1.varchar)("name_ar", { length: 255 }).notNull(),
    expense_category_id: (0, mysql_core_1.char)("expense_category_id", { length: 36 })
        .notNull()
        .references(() => expenseCategories_1.expenseCategories.id, { onDelete: "restrict" }),
    amount: (0, mysql_core_1.decimal)("amount", { precision: 14, scale: 2 }).notNull(),
    point_of_sale_id: (0, mysql_core_1.char)("point_of_sale_id", { length: 36 })
        .notNull()
        .references(() => pointsOfSale_1.pointsOfSale.id, { onDelete: "restrict" }),
    cashier_shift_id: (0, mysql_core_1.char)("cashier_shift_id", { length: 36 })
        .notNull()
        .references(() => cashierShifts_1.cashierShifts.id, { onDelete: "restrict" }),
    cashier_id: (0, mysql_core_1.char)("cashier_id", { length: 36 })
        .notNull()
        .references(() => cashiers_1.cashiers.id, { onDelete: "restrict" }),
    financial_account_id: (0, mysql_core_1.char)("financial_account_id", { length: 36 })
        .notNull()
        .references(() => financialAccounts_1.financialAccounts.id, { onDelete: "restrict" }),
    note: (0, mysql_core_1.text)("note"),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
