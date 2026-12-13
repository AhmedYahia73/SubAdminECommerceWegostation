"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sectionThemesRelations = exports.sectionThemes = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const sections_1 = require("./sections");
exports.sectionThemes = (0, mysql_core_1.mysqlTable)("section_themes", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull(),
    section_id: (0, mysql_core_1.char)("section_id", { length: 36 })
        .notNull()
        .references(() => sections_1.sections.id, { onDelete: "cascade" }),
    data: (0, mysql_core_1.json)("data").$type(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.sectionThemesRelations = (0, drizzle_orm_1.relations)(exports.sectionThemes, ({ one }) => ({
    section: one(sections_1.sections, {
        fields: [exports.sectionThemes.section_id],
        references: [sections_1.sections.id],
    }),
}));
