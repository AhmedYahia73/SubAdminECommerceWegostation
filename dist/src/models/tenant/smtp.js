"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.smtp = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.smtp = (0, mysql_core_1.mysqlTable)("smtp", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    mail_host: (0, mysql_core_1.varchar)("mail_host", { length: 255 }).notNull(),
    mail_port: (0, mysql_core_1.int)("mail_port").notNull(),
    mail_username: (0, mysql_core_1.varchar)("mail_username", { length: 255 }).notNull(),
    mail_password: (0, mysql_core_1.varchar)("mail_password", { length: 255 }).notNull(),
    mail_encryption: (0, mysql_core_1.varchar)("mail_encryption", { length: 50 }).notNull().default("ssl"),
    mail_from_address: (0, mysql_core_1.varchar)("mail_from_address", { length: 255 }).notNull(),
    mail_from_name: (0, mysql_core_1.varchar)("mail_from_name", { length: 255 }).notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
