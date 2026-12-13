import { mysqlTable, char, varchar, int, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const smtp = mysqlTable("smtp", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  mail_host: varchar("mail_host", { length: 255 }).notNull(),
  mail_port: int("mail_port").notNull(),
  mail_username: varchar("mail_username", { length: 255 }).notNull(),
  mail_password: varchar("mail_password", { length: 255 }).notNull(),
  mail_encryption: varchar("mail_encryption", { length: 50 }).notNull().default("ssl"),
  mail_from_address: varchar("mail_from_address", { length: 255 }).notNull(),
  mail_from_name: varchar("mail_from_name", { length: 255 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
