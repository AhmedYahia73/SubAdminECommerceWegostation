import {
  mysqlTable,
  char,
  decimal,
  boolean,
  mysqlEnum,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { orders } from "./orders";
import { financialAccounts } from "./financialAccounts";

export const orderPayments = mysqlTable("order_payment", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  order_id: char("order_id", { length: 36 })
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  financial_account_id: char("financial_account_id", { length: 36 })
    .notNull()
    .references(() => financialAccounts.id, { onDelete: "restrict" }),
  method: mysqlEnum("method", ["cash", "visa"]).default("cash").notNull(),
  amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
  cashier_id: char("cashier_id", { length: 36 }),
  cashier_shift_id: char("cashier_shift_id", { length: 36 }),
  point_of_sale_id: char("point_of_sale_id", { length: 36 }),
  is_due_payment: boolean("is_due_payment").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
