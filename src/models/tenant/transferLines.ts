import { mysqlTable, char, decimal, json, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { transfers } from "./transfers";
import { products } from "./products";
import { productValues } from "./productValues";

export const transferLines = mysqlTable("transfer_line", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  transfer_id: char("transfer_id", { length: 36 })
    .notNull()
    .references(() => transfers.id, { onDelete: "cascade" }),
  product_id: char("product_id", { length: 36 })
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  product_value_id: char("product_value_id", { length: 36 }).references(() => productValues.id, {
    onDelete: "restrict",
  }),
  quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
  unit_cost: decimal("unit_cost", { precision: 14, scale: 2 }),
  serials: json("serials").$type<string[]>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
