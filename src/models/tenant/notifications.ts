import { mysqlTable, char, text, boolean, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const notifications = mysqlTable("notifications", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  body: text("body").notNull(),
  is_read: boolean("is_read").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
