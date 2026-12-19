import { mysqlTable, char, boolean, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const posSettings = mysqlTable("pos_setting", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  enabled: boolean("enabled").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
