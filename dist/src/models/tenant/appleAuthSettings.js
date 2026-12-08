"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.appleAuthSettings = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.appleAuthSettings = (0, mysql_core_1.mysqlTable)("apple_auth_settings", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    client_id: (0, mysql_core_1.varchar)("client_id", { length: 500 }).notNull(),
    team_id: (0, mysql_core_1.varchar)("team_id", { length: 255 }).notNull(),
    key_id: (0, mysql_core_1.varchar)("key_id", { length: 255 }).notNull(),
    private_key: (0, mysql_core_1.text)("private_key").notNull(),
    status: (0, mysql_core_1.boolean)("status").notNull().default(false),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
