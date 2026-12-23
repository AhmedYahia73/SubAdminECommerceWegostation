import {
  mysqlTable,
  char,
  varchar,
  datetime,
  decimal,
  mysqlEnum,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { pointsOfSale } from "./pointsOfSale";
import { shifts } from "./shifts";

export const cashierShifts = mysqlTable("cashier_shift", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  point_of_sale_id: char("point_of_sale_id", { length: 36 })
    .notNull()
    .references(() => pointsOfSale.id, { onDelete: "restrict" }),
  point_of_sale_name: varchar("point_of_sale_name", { length: 255 }).notNull(),
  shift_id: char("shift_id", { length: 36 }).references(() => shifts.id, { onDelete: "set null" }),
  shift_name: varchar("shift_name", { length: 255 }),
  start_time: datetime("start_time").notNull(),
  end_time: datetime("end_time"),
  starting_balance: decimal("starting_balance", { precision: 14, scale: 2 })
    .default("0.00")
    .notNull(),
  returns_balance: decimal("returns_balance", { precision: 14, scale: 2 })
    .default("0.00")
    .notNull(),
  expenses_balance: decimal("expenses_balance", { precision: 14, scale: 2 })
    .default("0.00")
    .notNull(),
  balance: decimal("balance", { precision: 14, scale: 2 }),
  cash_collected: decimal("cash_collected", { precision: 14, scale: 2 }),
  cash_gap: decimal("cash_gap", { precision: 14, scale: 2 }),
  closed_by: mysqlEnum("closed_by", ["cashier"]),
  handover_notified_at: datetime("handover_notified_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});