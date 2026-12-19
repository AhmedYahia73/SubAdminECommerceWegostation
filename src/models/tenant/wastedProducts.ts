import { mysqlTable, char, decimal, json, text, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { products } from "./products";
import { productValues } from "./productValues";
import { branches } from "./branches";
import { warehouses } from "./warehouses";

export const wastedProducts = mysqlTable("wasted_product", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  product_id: char("product_id", { length: 36 })
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  product_value_id: char("product_value_id", { length: 36 }).references(() => productValues.id, {
    onDelete: "restrict",
  }),
  quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
  serials: json("serials").$type<string[]>().notNull(),
  branch_id: char("branch_id", { length: 36 }).references(() => branches.id, {
    onDelete: "restrict",
  }),
  warehouse_id: char("warehouse_id", { length: 36 }).references(() => warehouses.id, {
    onDelete: "restrict",
  }),
  note: text("note"),
  unit_cost: decimal("unit_cost", { precision: 14, scale: 2 }),
  stocking_id: char("stocking_id", { length: 36 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
