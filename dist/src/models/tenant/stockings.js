"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stockings = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const branches_1 = require("./branches");
const warehouses_1 = require("./warehouses");
const suppliers_1 = require("./suppliers");
exports.stockings = (0, mysql_core_1.mysqlTable)("stocking", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    type: (0, mysql_core_1.mysqlEnum)("type", ["full", "partial"]).notNull(),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 }).references(() => branches_1.branches.id, {
        onDelete: "restrict",
    }),
    warehouse_id: (0, mysql_core_1.char)("warehouse_id", { length: 36 }).references(() => warehouses_1.warehouses.id, {
        onDelete: "restrict",
    }),
    showed_stock: (0, mysql_core_1.decimal)("showed_stock", { precision: 14, scale: 3 }),
    hide_stock: (0, mysql_core_1.decimal)("hide_stock", { precision: 14, scale: 3 }),
    supplier_id: (0, mysql_core_1.char)("supplier_id", { length: 36 }).references(() => suppliers_1.suppliers.id, {
        onDelete: "restrict",
    }),
    purchase_id: (0, mysql_core_1.char)("purchase_id", { length: 36 }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
});
