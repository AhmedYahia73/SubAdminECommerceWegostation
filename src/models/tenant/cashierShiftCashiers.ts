import {
  mysqlTable,
  char,
  varchar,
  datetime,
  decimal,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { cashierShifts } from "./cashierShifts";
import { cashiers } from "./cashiers";

export const cashierShiftCashiers = mysqlTable(
  "cashier_shift_cashier",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    cashier_shift_id: char("cashier_shift_id", { length: 36 })
      .notNull()
      .references(() => cashierShifts.id, { onDelete: "cascade" }),
    cashier_id: char("cashier_id", { length: 36 })
      .notNull()
      .references(() => cashiers.id, { onDelete: "restrict" }),
    cashier_name: varchar("cashier_name", { length: 255 }).notNull(),
    joined_at: datetime("joined_at").notNull(),
    left_at: datetime("left_at"),
    starting_balance: decimal("starting_balance", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    cash_sales: decimal("cash_sales", { precision: 14, scale: 2 }).default("0.00").notNull(),
    returns_balance: decimal("returns_balance", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    expenses_balance: decimal("expenses_balance", { precision: 14, scale: 2 })
      .default("0.00")
      .notNull(),
    balance: decimal("balance", { precision: 14, scale: 2 }),
    cash_collected: decimal("cash_collected", { precision: 14, scale: 2 }),
    cash_gap: decimal("cash_gap", { precision: 14, scale: 2 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    uniqShiftCashier: uniqueIndex("uq_cashier_shift_cashier").on(
      table.cashier_shift_id,
      table.cashier_id
    ),
  })
);
