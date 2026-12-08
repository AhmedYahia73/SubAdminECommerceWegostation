"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.googleAuthSettings = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.googleAuthSettings = (0, mysql_core_1.mysqlTable)("google_auth_settings", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    client_id: (0, mysql_core_1.varchar)("client_id", { length: 500 }).notNull(),
    client_secret: (0, mysql_core_1.varchar)("client_secret", { length: 500 }).notNull(),
    status: (0, mysql_core_1.boolean)("status").notNull().default(false),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
