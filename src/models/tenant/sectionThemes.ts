import { mysqlTable, char, varchar, json, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { sections } from "./sections";

export const sectionThemes = mysqlTable("section_themes", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  section_id: char("section_id", { length: 36 })
    .notNull()
    .references(() => sections.id, { onDelete: "cascade" }),
  data: json("data").$type<any[]>(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const sectionThemesRelations = relations(sectionThemes, ({ one }) => ({
  section: one(sections, {
    fields: [sectionThemes.section_id],
    references: [sections.id],
  }),
}));
