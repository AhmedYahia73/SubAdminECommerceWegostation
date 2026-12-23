import {
  mysqlTable,
  char,
  varchar,
  decimal,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { orders } from "./orders";
import { branches } from "./branches";
import { financialAccounts } from "./financialAccounts";

export const posReturns = mysqlTable("pos_return", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  order_id: char("order_id", { length: 36 })
    .notNull()
    .references(() => orders.id, { onDelete: "restrict" }),
  order_number: varchar("order_number", { length: 50 }).notNull(),
  branch_id: char("branch_id", { length: 36 })
    .notNull()
    .references(() => branches.id, { onDelete: "restrict" }),
  point_of_sale_id: char("point_of_sale_id", { length: 36 }).notNull(),
  cashier_id: char("cashier_id", { length: 36 }).notNull(),
  cashier_shift_id: char("cashier_shift_id", { length: 36 }).notNull(),
  financial_account_id: char("financial_account_id", { length: 36 })
    .notNull()
    .references(() => financialAccounts.id, { onDelete: "restrict" }),
  total_amount: decimal("total_amount", { precision: 14, scale: 2 }).notNull(),
  refunded_amount: decimal("refunded_amount", { precision: 14, scale: 2 })
    .default("0.00")
    .notNull(),
  due_deducted_amount: decimal("due_deducted_amount", { precision: 14, scale: 2 })
    .default("0.00")
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
