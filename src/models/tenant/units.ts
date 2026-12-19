import {
  mysqlTable,
  char,
  varchar,
  text,
  decimal,
  mysqlEnum,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const units = mysqlTable("unit", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  name_ar: varchar("name_ar", { length: 255 }).notNull(),
  abbreviation: varchar("abbreviation", { length: 50 }).notNull(),
  base_unit_id: char("base_unit_id", { length: 36 }),
  value: decimal("value", { precision: 14, scale: 4 }),
  operator: mysqlEnum("operator", ["multiply", "divide"]),
  note: text("note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
