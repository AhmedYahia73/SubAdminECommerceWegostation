import { mysqlTable, char, timestamp, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { pointsOfSale } from "./pointsOfSale";
import { financialAccounts } from "./financialAccounts";

export const pointOfSaleFinancialAccounts = mysqlTable(
  "point_of_sale_financial_account",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    point_of_sale_id: char("point_of_sale_id", { length: 36 })
      .notNull()
      .references(() => pointsOfSale.id, { onDelete: "cascade" }),
    financial_account_id: char("financial_account_id", { length: 36 })
      .notNull()
      .references(() => financialAccounts.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    uniqPosAccount: uniqueIndex("uq_pos_financial_account").on(
      table.point_of_sale_id,
      table.financial_account_id
    ),
  })
);
