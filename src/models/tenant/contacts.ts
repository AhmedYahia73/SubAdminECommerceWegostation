import { mysqlTable, char, varchar, text, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const contacts = mysqlTable("contacts", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  f_name: varchar("f_name", { length: 255 }).notNull(),
  l_name: varchar("l_name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 50 }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  message: text("message").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
