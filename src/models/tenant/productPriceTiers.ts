import { mysqlTable, char, int, decimal, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { products } from "./products";
import { productValues } from "./productValues";

export const productPriceTiers = mysqlTable("product_price_tiers", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  product_id: char("product_id", { length: 36 })
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  product_value_id: char("product_value_id", { length: 36 }).references(
    () => productValues.id,
    { onDelete: "cascade" }
  ),
  quantity: int("quantity").notNull(),
  price: decimal("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const productPriceTiersRelations = relations(productPriceTiers, ({ one }) => ({
  product: one(products, {
    fields: [productPriceTiers.product_id],
    references: [products.id],
  }),
  productValue: one(productValues, {
    fields: [productPriceTiers.product_value_id],
    references: [productValues.id],
  }),
}));
