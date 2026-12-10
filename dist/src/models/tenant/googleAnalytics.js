"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.googleAnalytics = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.googleAnalytics = (0, mysql_core_1.mysqlTable)("google_analytics", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    tracking_id: (0, mysql_core_1.varchar)("tracking_id", { length: 255 }).notNull(),
    analytics_property_id: (0, mysql_core_1.varchar)("analytics_property_id", { length: 255 }).notNull(),
    status: (0, mysql_core_1.boolean)("status").notNull().default(false),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
