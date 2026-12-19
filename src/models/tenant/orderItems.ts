import { mysqlTable, char, decimal, json, int, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { orders } from "./orders";
import { products } from "./products";
import { productValues } from "./productValues";
import { bundles } from "./bundles";

export const orderItems = mysqlTable("order_items", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  order_id: char("order_id", { length: 36 })
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  product_id: char("product_id", { length: 36 })
    .references(() => products.id, { onDelete: "cascade" }),
  product_value_id: char("product_value_id", { length: 36 })
    .references(() => productValues.id, { onDelete: "set null" }),
  bundle_id: char("bundle_id", { length: 36 })
    .references(() => bundles.id, { onDelete: "set null" }),
  value_ids: json("value_ids").$type<string[]>().notNull(),
  quantity: int("quantity").default(1).notNull(),
  price: decimal("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  discount: decimal("discount", { precision: 10, scale: 2 }).default("0.00").notNull(),
  tax: decimal("tax", { precision: 10, scale: 2 }).default("0.00").notNull(),
  final_price: decimal("final_price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.order_id],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.product_id],
    references: [products.id],
  }),
  bundle: one(bundles, {
    fields: [orderItems.bundle_id],
    references: [bundles.id],
  }),
}));
