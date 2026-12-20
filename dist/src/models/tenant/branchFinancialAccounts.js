"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.branchFinancialAccounts = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const branches_1 = require("./branches");
const financialAccounts_1 = require("./financialAccounts");
exports.branchFinancialAccounts = (0, mysql_core_1.mysqlTable)("branch_financial_account", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 })
        .notNull()
        .references(() => branches_1.branches.id, { onDelete: "cascade" }),
    financial_account_id: (0, mysql_core_1.char)("financial_account_id", { length: 36 })
        .notNull()
        .references(() => financialAccounts_1.financialAccounts.id, { onDelete: "restrict" }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
}, (table) => ({
    uniqBranchAccount: (0, mysql_core_1.uniqueIndex)("uq_branch_financial_account").on(table.branch_id, table.financial_account_id),
}));
