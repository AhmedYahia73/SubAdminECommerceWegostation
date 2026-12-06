import { mysqlTable, char, json, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { bundles } from "./bundles";
import { products } from "./products";

export const bundleItems = mysqlTable("bundle_items", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  bundle_id: char("bundle_id", { length: 36 })
    .notNull()
    .references(() => bundles.id, { onDelete: "cascade" }),
  product_id: char("product_id", { length: 36 })
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  values_ids: json("values_ids").$type<string[]>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const bundleItemsRelations = relations(bundleItems, ({ one }) => ({
  bundle: one(bundles, {
    fields: [bundleItems.bundle_id],
    references: [bundles.id],
  }),
  product: one(products, {
    fields: [bundleItems.product_id],
    references: [products.id],
  }),
}));
