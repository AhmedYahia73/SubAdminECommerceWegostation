import { mysqlTable, char, decimal, timestamp, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { productBranchPrices } from "./productBranchPrices";
import { productValues } from "./productValues";

export const productBranchPriceValues = mysqlTable(
  "product_branch_price_value",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    product_branch_price_id: char("product_branch_price_id", { length: 36 })
      .notNull()
      .references(() => productBranchPrices.id, { onDelete: "cascade" }),
    product_value_id: char("product_value_id", { length: 36 })
      .notNull()
      .references(() => productValues.id, { onDelete: "cascade" }),
    price: decimal("price", { precision: 14, scale: 2 }).default("0.00").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    uniqBranchPriceValue: uniqueIndex("uq_branch_price_value").on(
      table.product_branch_price_id,
      table.product_value_id
    ),
  })
);
