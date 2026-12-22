"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pointsOfSale = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const branches_1 = require("./branches");
exports.pointsOfSale = (0, mysql_core_1.mysqlTable)("point_of_sale", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull(),
    name_ar: (0, mysql_core_1.varchar)("name_ar", { length: 255 }).notNull(),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 })
        .notNull()
        .references(() => branches_1.branches.id, { onDelete: "restrict" }),
    print_type: (0, mysql_core_1.mysqlEnum)("print_type", ["usb", "network"]).notNull(),
    printer_host: (0, mysql_core_1.varchar)("printer_host", { length: 255 }),
    printer_name: (0, mysql_core_1.varchar)("printer_name", { length: 255 }).notNull(),
    printer_ip: (0, mysql_core_1.varchar)("printer_ip", { length: 255 }).notNull(),
    status: (0, mysql_core_1.mysqlEnum)("status", ["active", "inactive"]).default("active").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
