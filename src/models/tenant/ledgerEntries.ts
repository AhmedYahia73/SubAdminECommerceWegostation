import { mysqlTable, char, date, varchar, decimal, mysqlEnum, timestamp, index } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { products } from "./products";

export const ledgerEntries = mysqlTable(
  "ledger_entry",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    date: date("date").notNull(),
    transaction_type: mysqlEnum("transaction_type", [
      "purchase",
      "sale",
      "expense",
      "waste",
      "adjustment",
      "return",
    ]).notNull(),
    action_type: mysqlEnum("action_type", ["debit", "credit"]).notNull(),
    amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
    reference: varchar("reference", { length: 100 }).notNull(),
    product_id: char("product_id", { length: 36 }).references(() => products.id, {
      onDelete: "set null",
    }),
    product_name: varchar("product_name", { length: 255 }),
    source_type: varchar("source_type", { length: 50 }).notNull(),
    source_id: char("source_id", { length: 36 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    idxSource: index("idx_ledger_entry_source").on(table.source_type, table.source_id),
    idxDateType: index("idx_ledger_entry_date_type").on(table.date, table.transaction_type),
  })
);
