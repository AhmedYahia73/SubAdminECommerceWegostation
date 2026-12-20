"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shifts = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.shifts = (0, mysql_core_1.mysqlTable)("shift", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull(),
    start_time: (0, mysql_core_1.time)("start_time").notNull(),
    max_start_time: (0, mysql_core_1.time)("max_start_time").notNull(),
    end_time: (0, mysql_core_1.time)("end_time").notNull(),
    status: (0, mysql_core_1.mysqlEnum)("status", ["active", "inactive"]).default("active").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
