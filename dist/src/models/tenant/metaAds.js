"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.metaAds = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.metaAds = (0, mysql_core_1.mysqlTable)("meta_ads", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    ad_account_id: (0, mysql_core_1.varchar)("ad_account_id", { length: 255 }).notNull(),
    access_token: (0, mysql_core_1.text)("access_token").notNull(),
    app_id: (0, mysql_core_1.varchar)("app_id", { length: 255 }),
    app_secret: (0, mysql_core_1.text)("app_secret"),
    pixel_id: (0, mysql_core_1.varchar)("pixel_id", { length: 255 }),
    api_version: (0, mysql_core_1.varchar)("api_version", { length: 20 }).notNull().default("v21.0"),
    status: (0, mysql_core_1.boolean)("status").notNull().default(true),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
