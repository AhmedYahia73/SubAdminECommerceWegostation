import { mysqlTable, char, date, decimal, json, timestamp, index } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { purchases } from "./purchases";
import { products } from "./products";
import { productValues } from "./productValues";

export const purchaseLines = mysqlTable(
  "purchase_line",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    purchase_id: char("purchase_id", { length: 36 })
      .notNull()
      .references(() => purchases.id, { onDelete: "cascade" }),
    product_id: char("product_id", { length: 36 })
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    product_value_id: char("product_value_id", { length: 36 }).references(() => productValues.id, {
      onDelete: "restrict",
    }),
    expiry_date: date("expiry_date"),
    quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
    cost: decimal("cost", { precision: 14, scale: 2 }).notNull(),
    discount: decimal("discount", { precision: 14, scale: 2 }).default("0.00").notNull(),
    tax: decimal("tax", { precision: 14, scale: 2 }).default("0.00").notNull(),
    net_cost: decimal("net_cost", { precision: 14, scale: 2 }).notNull(),
    subtotal: decimal("subtotal", { precision: 14, scale: 2 }).notNull(),
    serials: json("serials").$type<string[]>().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    idxProductCreated: index("idx_purchase_line_product_created").on(
      table.product_id,
      table.product_value_id,
      table.createdAt
    ),
  })
);
