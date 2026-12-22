import { mysqlTable, char, varchar, decimal, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { cities } from "./cities";

export const suppliers = mysqlTable("supplier", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 50 }).notNull(),
  company_name: varchar("company_name", { length: 255 }),
  email: varchar("email", { length: 255 }),
  address: varchar("address", { length: 255 }),
  city_id: char("city_id", { length: 36 }).references(() => cities.id, { onDelete: "set null" }),
  debit: decimal("debit", { precision: 14, scale: 2 }).default("0.00").notNull(),
  credit: decimal("credit", { precision: 14, scale: 2 }).default("0.00").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
