"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sections = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.sections = (0, mysql_core_1.mysqlTable)("sections", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull().unique(),
    theme_name: (0, mysql_core_1.varchar)("theme_name", { length: 255 }).notNull(),
    type: (0, mysql_core_1.varchar)("type", { length: 100 }),
    order: (0, mysql_core_1.int)("order").default(1).notNull(),
    settings: (0, mysql_core_1.longtext)("settings"),
    data: (0, mysql_core_1.longtext)("data"),
    status: (0, mysql_core_1.boolean)("status").default(true).notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
