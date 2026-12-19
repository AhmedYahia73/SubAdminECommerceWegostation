import { mysqlTable, char, varchar, decimal, text, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { expenseCategories } from "./expenseCategories";
import { pointsOfSale } from "./pointsOfSale";
import { cashierShifts } from "./cashierShifts";
import { cashiers } from "./cashiers";
import { financialAccounts } from "./financialAccounts";

export const expenses = mysqlTable("expense", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  name_ar: varchar("name_ar", { length: 255 }).notNull(),
  expense_category_id: char("expense_category_id", { length: 36 })
    .notNull()
    .references(() => expenseCategories.id, { onDelete: "restrict" }),
  amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
  point_of_sale_id: char("point_of_sale_id", { length: 36 })
    .notNull()
    .references(() => pointsOfSale.id, { onDelete: "restrict" }),
  cashier_shift_id: char("cashier_shift_id", { length: 36 })
    .notNull()
    .references(() => cashierShifts.id, { onDelete: "restrict" }),
  cashier_id: char("cashier_id", { length: 36 })
    .notNull()
    .references(() => cashiers.id, { onDelete: "restrict" }),
  financial_account_id: char("financial_account_id", { length: 36 })
    .notNull()
    .references(() => financialAccounts.id, { onDelete: "restrict" }),
  note: text("note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
