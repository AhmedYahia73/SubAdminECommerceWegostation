"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.units = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.units = (0, mysql_core_1.mysqlTable)("unit", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull(),
    name_ar: (0, mysql_core_1.varchar)("name_ar", { length: 255 }).notNull(),
    abbreviation: (0, mysql_core_1.varchar)("abbreviation", { length: 50 }).notNull(),
    base_unit_id: (0, mysql_core_1.char)("base_unit_id", { length: 36 }),
    value: (0, mysql_core_1.decimal)("value", { precision: 14, scale: 4 }),
    operator: (0, mysql_core_1.mysqlEnum)("operator", ["multiply", "divide"]),
    note: (0, mysql_core_1.text)("note"),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
