import { mysqlTable, char, timestamp, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { centralSections } from "./sections";
import { centralThemes } from "./themes";

export const centralThemeSections = mysqlTable(
  "theme_sections",
  {
    id: char("id", { length: 36 })
      .primaryKey()
      .default(sql`(UUID())`),
    section_id: char("section_id", { length: 36 })
      .notNull()
      .references(() => centralSections.id, { onDelete: "cascade" }),
    theme_id: char("theme_id", { length: 36 })
      .notNull()
      .references(() => centralThemes.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [uniqueIndex("uq_theme_section").on(table.section_id, table.theme_id)]
);
