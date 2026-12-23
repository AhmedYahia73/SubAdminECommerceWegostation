import {
  mysqlTable,
  char,
  int,
  decimal,
  date,
  datetime,
  mysqlEnum,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { orders } from "./orders";

export const orderInstallments = mysqlTable("order_installment", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  order_id: char("order_id", { length: 36 })
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  month_number: int("month_number").notNull(),
  amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
  paid_amount: decimal("paid_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
  due_date: date("due_date", { mode: "string" }).notNull(),
  status: mysqlEnum("status", ["pending", "partial", "paid"]).default("pending").notNull(),
  paid_at: datetime("paid_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
