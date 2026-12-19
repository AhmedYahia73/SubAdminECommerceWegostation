import { mysqlTable, char, timestamp, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { branches } from "./branches";
import { financialAccounts } from "./financialAccounts";

export const branchFinancialAccounts = mysqlTable(
  "branch_financial_account",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    branch_id: char("branch_id", { length: 36 })
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    financial_account_id: char("financial_account_id", { length: 36 })
      .notNull()
      .references(() => financialAccounts.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    uniqBranchAccount: uniqueIndex("uq_branch_financial_account").on(
      table.branch_id,
      table.financial_account_id
    ),
  })
);
