import {
  mysqlTable,
  char,
  varchar,
  json,
  boolean,
  int,
  mysqlEnum,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { shifts } from "./shifts";

export const cashiers = mysqlTable("cashier", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 50 }).notNull().unique(),
  password: varchar("password", { length: 255 }).notNull(),
  doc_images: json("doc_images").$type<string[]>().notNull(),
  shift_id: char("shift_id", { length: 36 }).references(() => shifts.id, { onDelete: "restrict" }),
  is_manager: boolean("is_manager").default(false).notNull(),
  report_access: mysqlEnum("report_access", ["full", "partial", "none"]).default("none").notNull(),
  status: mysqlEnum("status", ["active", "inactive"]).default("active").notNull(),
  current_point_of_sale_id: char("current_point_of_sale_id", { length: 36 }),
  current_cashier_shift_id: char("current_cashier_shift_id", { length: 36 }),
  token_version: int("token_version").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
