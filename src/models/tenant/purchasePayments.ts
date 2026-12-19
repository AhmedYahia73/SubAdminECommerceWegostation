import { mysqlTable, char, decimal, date, timestamp, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { purchases } from "./purchases";
import { financialAccounts } from "./financialAccounts";

export const purchasePayments = mysqlTable(
  "purchase_payment",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    purchase_id: char("purchase_id", { length: 36 })
      .notNull()
      .references(() => purchases.id, { onDelete: "cascade" }),
    financial_account_id: char("financial_account_id", { length: 36 })
      .notNull()
      .references(() => financialAccounts.id, { onDelete: "restrict" }),
    amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
    date: date("date").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    uniqPurchaseAccount: uniqueIndex("uq_purchase_payment_account").on(
      table.purchase_id,
      table.financial_account_id
    ),
  })
);
