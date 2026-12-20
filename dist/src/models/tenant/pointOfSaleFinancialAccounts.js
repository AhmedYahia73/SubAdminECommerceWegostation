"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pointOfSaleFinancialAccounts = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const pointsOfSale_1 = require("./pointsOfSale");
const financialAccounts_1 = require("./financialAccounts");
exports.pointOfSaleFinancialAccounts = (0, mysql_core_1.mysqlTable)("point_of_sale_financial_account", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    point_of_sale_id: (0, mysql_core_1.char)("point_of_sale_id", { length: 36 })
        .notNull()
        .references(() => pointsOfSale_1.pointsOfSale.id, { onDelete: "cascade" }),
    financial_account_id: (0, mysql_core_1.char)("financial_account_id", { length: 36 })
        .notNull()
        .references(() => financialAccounts_1.financialAccounts.id, { onDelete: "restrict" }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
}, (table) => ({
    uniqPosAccount: (0, mysql_core_1.uniqueIndex)("uq_pos_financial_account").on(table.point_of_sale_id, table.financial_account_id),
}));
