"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.boosta = exports.boostaEnvironmentEnum = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.boostaEnvironmentEnum = (0, mysql_core_1.mysqlEnum)("environment", ["Staging", "Live"]);
exports.boosta = (0, mysql_core_1.mysqlTable)("boosta", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    api_key: (0, mysql_core_1.text)("api_key").notNull(),
    business_location_id: (0, mysql_core_1.varchar)("business_location_id", { length: 255 }),
    webhook_secret: (0, mysql_core_1.text)("webhook_secret"),
    environment: (0, mysql_core_1.mysqlEnum)("environment", ["Staging", "Live"])
        .notNull()
        .default("Live"),
    status: (0, mysql_core_1.boolean)("status").notNull().default(true),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
