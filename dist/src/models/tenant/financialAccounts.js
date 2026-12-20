"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.financialAccounts = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.financialAccounts = (0, mysql_core_1.mysqlTable)("financial_account", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull(),
    name_ar: (0, mysql_core_1.varchar)("name_ar", { length: 255 }).notNull(),
    start_cash: (0, mysql_core_1.decimal)("start_cash", { precision: 14, scale: 2 }).default("0.00").notNull(),
    balance: (0, mysql_core_1.decimal)("balance", { precision: 14, scale: 2 }).default("0.00").notNull(),
    icon: (0, mysql_core_1.varchar)("icon", { length: 500 }),
    is_default: (0, mysql_core_1.boolean)("is_default").default(false).notNull(),
    status: (0, mysql_core_1.mysqlEnum)("status", ["active", "inactive"]).default("active").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
