import { mysqlTable, char, varchar, boolean, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const googleAuthSettings = mysqlTable("google_auth_settings", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  client_id: varchar("client_id", { length: 500 }).notNull(),
  client_secret: varchar("client_secret", { length: 500 }).notNull(),
  status: boolean("status").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
