import { mysqlTable, char, decimal, json, text, mysqlEnum, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { stockings } from "./stockings";
import { products } from "./products";
import { productValues } from "./productValues";

export const stockingLines = mysqlTable("stocking_line", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  stocking_id: char("stocking_id", { length: 36 })
    .notNull()
    .references(() => stockings.id, { onDelete: "cascade" }),
  product_id: char("product_id", { length: 36 })
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  product_value_id: char("product_value_id", { length: 36 }).references(() => productValues.id, {
    onDelete: "restrict",
  }),
  system_qty: decimal("system_qty", { precision: 14, scale: 3 }).notNull(),
  counted_qty: decimal("counted_qty", { precision: 14, scale: 3 }).notNull(),
  difference: decimal("difference", { precision: 14, scale: 3 }).notNull(),
  adjustment: mysqlEnum("adjustment", ["none", "purchase", "edit", "waste"]).notNull(),
  note: text("note"),
  cost: decimal("cost", { precision: 14, scale: 2 }),
  serials: json("serials").$type<string[]>().notNull(),
  purchase_line_id: char("purchase_line_id", { length: 36 }),
  wasted_product_id: char("wasted_product_id", { length: 36 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
