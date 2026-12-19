import { mysqlTable, char, decimal, boolean, timestamp, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { products } from "./products";
import { branches } from "./branches";

export const productBranchPrices = mysqlTable(
  "product_branch_price",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    product_id: char("product_id", { length: 36 })
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    branch_id: char("branch_id", { length: 36 })
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    price: decimal("price", { precision: 14, scale: 2 }).default("0.00").notNull(),
    active: boolean("active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    uniqProductBranch: uniqueIndex("uq_product_branch_price").on(
      table.product_id,
      table.branch_id
    ),
  })
);
