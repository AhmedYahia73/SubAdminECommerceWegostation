import { mysqlTable, char, varchar, boolean, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const googleAnalytics = mysqlTable("google_analytics", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  tracking_id: varchar("tracking_id", { length: 255 }).notNull(),
  analytics_property_id: varchar("analytics_property_id", { length: 255 }).notNull(),
  status: boolean("status").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
