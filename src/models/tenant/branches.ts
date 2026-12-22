import { mysqlTable, char, varchar, decimal, mysqlEnum, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const branches = mysqlTable("branch", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  name_ar: varchar("name_ar", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["active", "inactive"]).default("active").notNull(),
  lat: decimal("lat", { precision: 10, scale: 7 }),
  lng: decimal("lng", { precision: 10, scale: 7 }),
  stock: decimal("stock", { precision: 14, scale: 3 }).default("0.000").notNull(),
  showed_stock: decimal("showed_stock", { precision: 14, scale: 3 }).default("0.000").notNull(),
  hide_stock: decimal("hide_stock", { precision: 14, scale: 3 }).default("0.000").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
