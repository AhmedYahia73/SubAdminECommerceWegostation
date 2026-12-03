import { mysqlTable, char, decimal, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { products } from "./products";
import { customers } from "./customers";

export const customerReviews = mysqlTable("customer_review", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  product_id: char("product_id", { length: 36 })
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  customer_id: char("customer_id", { length: 36 })
    .notNull()
    .references(() => customers.id, { onDelete: "cascade" }),
  rate: decimal("rate", { precision: 3, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const customerReviewsRelations = relations(customerReviews, ({ one }) => ({
  product: one(products, {
    fields: [customerReviews.product_id],
    references: [products.id],
  }),
  customer: one(customers, {
    fields: [customerReviews.customer_id],
    references: [customers.id],
  }),
}));
