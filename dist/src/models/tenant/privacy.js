"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.privacy = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.privacy = (0, mysql_core_1.mysqlTable)("privacy", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    privacy: (0, mysql_core_1.longtext)("privacy"),
    policy: (0, mysql_core_1.longtext)("policy"),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
