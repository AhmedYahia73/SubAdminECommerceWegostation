import { mysqlTable, char, longtext, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const terms = mysqlTable("terms", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  terms: longtext("terms"),
  conditions: longtext("conditions"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
