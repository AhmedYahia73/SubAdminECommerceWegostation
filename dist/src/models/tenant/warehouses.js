"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.warehouses = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.warehouses = (0, mysql_core_1.mysqlTable)("warehouse", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull(),
    name_ar: (0, mysql_core_1.varchar)("name_ar", { length: 255 }).notNull(),
    all_branches: (0, mysql_core_1.boolean)("all_branches").default(false).notNull(),
    status: (0, mysql_core_1.mysqlEnum)("status", ["active", "inactive"]).default("active").notNull(),
    stock: (0, mysql_core_1.decimal)("stock", { precision: 14, scale: 3 }).default("0.000").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
