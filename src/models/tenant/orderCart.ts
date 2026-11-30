import { mysqlTable, char, decimal, varchar, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { customers } from "./customers";
import { orderProduct } from "./orderProduct";

export const orderCart = mysqlTable("order_cart", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  price: decimal("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  discount: decimal("discount", { precision: 10, scale: 2 }).default("0.00").notNull(),
  tax: decimal("tax", { precision: 10, scale: 2 }).default("0.00").notNull(),
  final_price: decimal("final_price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  customer_id: char("customer_id", { length: 36 }).references(() => customers.id, {
    onDelete: "set null",
  }),
  unique_key: varchar("unique_key", { length: 255 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const orderCartRelations = relations(orderCart, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orderCart.customer_id],
    references: [customers.id],
  }),
  items: many(orderProduct),
}));
