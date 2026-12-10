import { mysqlTable, char, json, int, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { refunds } from "./refunds";
import { products } from "./products";
import { bundles } from "./bundles";

export const refundProducts = mysqlTable("refund_products", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  refund_id: char("refund_id", { length: 36 })
    .notNull()
    .references(() => refunds.id, { onDelete: "cascade" }),
  product_id: char("product_id", { length: 36 })
    .references(() => products.id, { onDelete: "cascade" }),
  bundle_id: char("bundle_id", { length: 36 })
    .references(() => bundles.id, { onDelete: "set null" }),
  values_ids: json("values_ids").$type<string[]>().notNull(),
  quantity: int("quantity").default(1).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const refundProductsRelations = relations(refundProducts, ({ one }) => ({
  refund: one(refunds, {
    fields: [refundProducts.refund_id],
    references: [refunds.id],
  }),
  product: one(products, {
    fields: [refundProducts.product_id],
    references: [products.id],
  }),
  bundle: one(bundles, {
    fields: [refundProducts.bundle_id],
    references: [bundles.id],
  }),
}));
