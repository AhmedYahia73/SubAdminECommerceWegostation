import { mysqlTable, char, varchar, mysqlEnum, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { branches } from "./branches";

export const pointsOfSale = mysqlTable("point_of_sale", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  name_ar: varchar("name_ar", { length: 255 }).notNull(),
  branch_id: char("branch_id", { length: 36 })
    .notNull()
    .references(() => branches.id, { onDelete: "restrict" }),
  print_type: mysqlEnum("print_type", ["usb", "network"]).notNull(),
  printer_host: varchar("printer_host", { length: 255 }),
  printer_name: varchar("printer_name", { length: 255 }).notNull(),
  printer_ip: varchar("printer_ip", { length: 255 }).notNull(),
  status: mysqlEnum("status", ["active", "inactive"]).default("active").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
