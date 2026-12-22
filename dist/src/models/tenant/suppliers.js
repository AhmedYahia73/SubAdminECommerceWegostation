"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.suppliers = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const cities_1 = require("./cities");
exports.suppliers = (0, mysql_core_1.mysqlTable)("supplier", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull(),
    phone: (0, mysql_core_1.varchar)("phone", { length: 50 }).notNull(),
    company_name: (0, mysql_core_1.varchar)("company_name", { length: 255 }),
    email: (0, mysql_core_1.varchar)("email", { length: 255 }),
    address: (0, mysql_core_1.varchar)("address", { length: 255 }),
    city_id: (0, mysql_core_1.char)("city_id", { length: 36 }).references(() => cities_1.cities.id, { onDelete: "set null" }),
    debit: (0, mysql_core_1.decimal)("debit", { precision: 14, scale: 2 }).default("0.00").notNull(),
    credit: (0, mysql_core_1.decimal)("credit", { precision: 14, scale: 2 }).default("0.00").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
