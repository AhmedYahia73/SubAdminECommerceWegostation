import {
  mysqlTable,
  char,
  decimal,
  text,
  boolean,
  mysqlEnum,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { orders } from "./orders";
import { customers } from "./customers";
import { refundProducts } from "./refundProducts";

export const refunds = mysqlTable("refunds", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  order_id: char("order_id", { length: 36 })
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  customer_id: char("customer_id", { length: 36 }).references(() => customers.id, {
    onDelete: "set null",
  }),
  is_guest: boolean("is_guest").default(false).notNull(),
  final_price: decimal("final_price", { precision: 10, scale: 2 })
    .default("0.00")
    .notNull(),
  reject_reason: text("reject_reason"),
  reasons: text("reasons"),
  status: mysqlEnum("status", ["pending", "approve", "reject"])
    .default("pending")
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const refundsRelations = relations(refunds, ({ one, many }) => ({
  order: one(orders, {
    fields: [refunds.order_id],
    references: [orders.id],
  }),
  customer: one(customers, {
    fields: [refunds.customer_id],
    references: [customers.id],
  }),
  items: many(refundProducts),
}));
