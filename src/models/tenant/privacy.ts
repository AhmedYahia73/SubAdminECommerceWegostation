import { mysqlTable, char, longtext, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const privacy = mysqlTable("privacy", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  privacy: longtext("privacy"),
  policy: longtext("policy"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
