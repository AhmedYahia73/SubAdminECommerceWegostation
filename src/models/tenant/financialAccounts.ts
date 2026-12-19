import {
  mysqlTable,
  char,
  varchar,
  decimal,
  boolean,
  mysqlEnum,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const financialAccounts = mysqlTable("financial_account", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  name_ar: varchar("name_ar", { length: 255 }).notNull(),
  start_cash: decimal("start_cash", { precision: 14, scale: 2 }).default("0.00").notNull(),
  balance: decimal("balance", { precision: 14, scale: 2 }).default("0.00").notNull(),
  icon: varchar("icon", { length: 500 }),
  is_default: boolean("is_default").default(false).notNull(),
  status: mysqlEnum("status", ["active", "inactive"]).default("active").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
