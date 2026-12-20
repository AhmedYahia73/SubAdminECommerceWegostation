"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cashiers = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const shifts_1 = require("./shifts");
exports.cashiers = (0, mysql_core_1.mysqlTable)("cashier", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull(),
    phone: (0, mysql_core_1.varchar)("phone", { length: 50 }).notNull().unique(),
    password: (0, mysql_core_1.varchar)("password", { length: 255 }).notNull(),
    doc_images: (0, mysql_core_1.json)("doc_images").$type().notNull(),
    shift_id: (0, mysql_core_1.char)("shift_id", { length: 36 }).references(() => shifts_1.shifts.id, { onDelete: "restrict" }),
    is_manager: (0, mysql_core_1.boolean)("is_manager").default(false).notNull(),
    report_access: (0, mysql_core_1.mysqlEnum)("report_access", ["full", "partial", "none"]).default("none").notNull(),
    status: (0, mysql_core_1.mysqlEnum)("status", ["active", "inactive"]).default("active").notNull(),
    current_point_of_sale_id: (0, mysql_core_1.char)("current_point_of_sale_id", { length: 36 }),
    current_cashier_shift_id: (0, mysql_core_1.char)("current_cashier_shift_id", { length: 36 }),
    token_version: (0, mysql_core_1.int)("token_version").default(0).notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
