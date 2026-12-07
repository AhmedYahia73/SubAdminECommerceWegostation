"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.terms = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.terms = (0, mysql_core_1.mysqlTable)("terms", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    terms: (0, mysql_core_1.longtext)("terms"),
    conditions: (0, mysql_core_1.longtext)("conditions"),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
