"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.productSerials = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const products_1 = require("./products");
const productValues_1 = require("./productValues");
const branches_1 = require("./branches");
const warehouses_1 = require("./warehouses");
exports.productSerials = (0, mysql_core_1.mysqlTable)("product_serial", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "cascade" }),
    product_value_id: (0, mysql_core_1.char)("product_value_id", { length: 36 }).references(() => productValues_1.productValues.id, {
        onDelete: "cascade",
    }),
    serial: (0, mysql_core_1.varchar)("serial", { length: 191 }).notNull(),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 }).references(() => branches_1.branches.id, {
        onDelete: "set null",
    }),
    warehouse_id: (0, mysql_core_1.char)("warehouse_id", { length: 36 }).references(() => warehouses_1.warehouses.id, {
        onDelete: "set null",
    }),
    status: (0, mysql_core_1.mysqlEnum)("status", ["in_stock", "sold", "wasted"]).default("in_stock").notNull(),
    purchase_line_id: (0, mysql_core_1.char)("purchase_line_id", { length: 36 }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
    uniqProductSerial: (0, mysql_core_1.uniqueIndex)("uq_product_serial").on(table.product_id, table.serial),
}));
