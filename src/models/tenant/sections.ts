import { mysqlTable, char, varchar, int, longtext, boolean, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const sections = mysqlTable("sections", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull().unique(),
  theme_name: varchar("theme_name", { length: 255 }).notNull(),
  type: varchar("type", { length: 100 }),
  order: int("order").default(1).notNull(),
  settings: longtext("settings"),
  data: longtext("data"),
  status: boolean("status").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
