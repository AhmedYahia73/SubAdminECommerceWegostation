"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.paymob = exports.paymobTypeEnum = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.paymobTypeEnum = (0, mysql_core_1.mysqlEnum)("type", ["test", "live"]);
exports.paymob = (0, mysql_core_1.mysqlTable)("paymob", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.json)("name").$type().notNull(),
    logo: (0, mysql_core_1.varchar)("logo", { length: 500 }).notNull(),
    api_key: (0, mysql_core_1.text)("api_key").notNull(),
    iframe_id: (0, mysql_core_1.varchar)("iframe_id", { length: 255 }),
    integration_id: (0, mysql_core_1.varchar)("integration_id", { length: 255 }),
    wallet_integration_id: (0, mysql_core_1.varchar)("wallet_integration_id", { length: 255 }),
    wallet_name: (0, mysql_core_1.json)("wallet_name").$type(),
    wallet_logo: (0, mysql_core_1.varchar)("wallet_logo", { length: 500 }),
    wallet_status: (0, mysql_core_1.boolean)("wallet_status").notNull().default(true),
    hmac: (0, mysql_core_1.text)("hmac").notNull(),
    type: (0, mysql_core_1.mysqlEnum)("type", ["test", "live"]).notNull().default("test"),
    status: (0, mysql_core_1.boolean)("status").notNull().default(true),
    callback_url: (0, mysql_core_1.varchar)("callback_url", { length: 500 }).default("{subdomain}/api/paymob_callback"),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
