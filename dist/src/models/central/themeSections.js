"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.centralThemeSections = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const sections_1 = require("./sections");
const themes_1 = require("./themes");
exports.centralThemeSections = (0, mysql_core_1.mysqlTable)("theme_sections", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    section_id: (0, mysql_core_1.char)("section_id", { length: 36 })
        .notNull()
        .references(() => sections_1.centralSections.id, { onDelete: "cascade" }),
    theme_id: (0, mysql_core_1.char)("theme_id", { length: 36 })
        .notNull()
        .references(() => themes_1.centralThemes.id, { onDelete: "cascade" }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => [(0, mysql_core_1.uniqueIndex)("uq_theme_section").on(table.section_id, table.theme_id)]);
