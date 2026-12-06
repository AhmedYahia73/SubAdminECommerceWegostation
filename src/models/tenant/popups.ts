import { mysqlTable, char, json, varchar, boolean, date, mysqlEnum, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { products } from "./products";
import { categories } from "./categories";
import { discounts } from "./discounts";

export const popups = mysqlTable("popup", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  image: json("image").$type<string[]>().notNull(),
  type: mysqlEnum("type", ["link", "product", "category", "discount", "without"])
    .default("link")
    .notNull(),
  link: varchar("link", { length: 500 }),
  product_id: char("product_id", { length: 36 }).references(() => products.id, {
    onDelete: "cascade",
  }),
  category_id: char("category_id", { length: 36 }).references(() => categories.id, {
    onDelete: "cascade",
  }),
  discount_id: char("discount_id", { length: 36 }).references(() => discounts.id, {
    onDelete: "cascade",
  }),
  name: json("name").$type<{ [key: string]: string }>().notNull(),
  description: json("description").$type<{ [key: string]: string }>(),
  start_date: date("start_date", { mode: "string" }),
  end_date: date("end_date", { mode: "string" }),
  status: boolean("status").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
