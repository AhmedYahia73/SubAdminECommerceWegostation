import { mysqlTable, char, varchar, text, boolean, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const appleAuthSettings = mysqlTable("apple_auth_settings", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  client_id: varchar("client_id", { length: 500 }).notNull(),
  team_id: varchar("team_id", { length: 255 }).notNull(),
  key_id: varchar("key_id", { length: 255 }).notNull(),
  private_key: text("private_key").notNull(),
  status: boolean("status").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
