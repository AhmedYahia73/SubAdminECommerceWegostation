import {
  mysqlTable,
  char,
  decimal,
  json,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { posReturns } from "./posReturns";
import { orderItems } from "./orderItems";
import { products } from "./products";

export const posReturnLines = mysqlTable("pos_return_line", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  return_id: char("return_id", { length: 36 })
    .notNull()
    .references(() => posReturns.id, { onDelete: "cascade" }),
  order_item_id: char("order_item_id", { length: 36 })
    .notNull()
    .references(() => orderItems.id, { onDelete: "restrict" }),
  product_id: char("product_id", { length: 36 })
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  product_value_id: char("product_value_id", { length: 36 }),
  quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
  amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
  serials: json("serials").$type<string[]>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
