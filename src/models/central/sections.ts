import { mysqlTable, char, varchar, boolean, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { centralThemes } from "./themes";

export const centralSections = mysqlTable("sections", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  theme_id: char("theme_id", { length: 36 })
    .notNull()
    .references(() => centralThemes.id, { onDelete: "cascade" }),
  status: boolean("status").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
