import { mysqlTable, char, decimal, json, int, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { products } from "./products";
import { bundles } from "./bundles";
import { orderCart } from "./orderCart";

export const orderProduct = mysqlTable("order_product", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  order_cart_id: char("order_cart_id", { length: 36 })
    .notNull()
    .references(() => orderCart.id, { onDelete: "cascade" }),
  product_id: char("product_id", { length: 36 })
    .references(() => products.id, { onDelete: "cascade" }),
  bundle_id: char("bundle_id", { length: 36 })
    .references(() => bundles.id, { onDelete: "cascade" }),
  value_ids: json("value_ids").$type<string[]>().notNull(),
  quantity: int("quantity").default(1).notNull(),
  price: decimal("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  discount: decimal("discount", { precision: 10, scale: 2 }).default("0.00").notNull(),
  tax: decimal("tax", { precision: 10, scale: 2 }).default("0.00").notNull(),
  final_price: decimal("final_price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const orderProductRelations = relations(orderProduct, ({ one }) => ({
  orderCart: one(orderCart, {
    fields: [orderProduct.order_cart_id],
    references: [orderCart.id],
  }),
  product: one(products, {
    fields: [orderProduct.product_id],
    references: [products.id],
  }),
  bundle: one(bundles, {
    fields: [orderProduct.bundle_id],
    references: [bundles.id],
  }),
}));
