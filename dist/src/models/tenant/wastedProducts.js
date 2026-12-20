"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.wastedProducts = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const products_1 = require("./products");
const productValues_1 = require("./productValues");
const branches_1 = require("./branches");
const warehouses_1 = require("./warehouses");
exports.wastedProducts = (0, mysql_core_1.mysqlTable)("wasted_product", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "restrict" }),
    product_value_id: (0, mysql_core_1.char)("product_value_id", { length: 36 }).references(() => productValues_1.productValues.id, {
        onDelete: "restrict",
    }),
    quantity: (0, mysql_core_1.decimal)("quantity", { precision: 14, scale: 3 }).notNull(),
    serials: (0, mysql_core_1.json)("serials").$type().notNull(),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 }).references(() => branches_1.branches.id, {
        onDelete: "restrict",
    }),
    warehouse_id: (0, mysql_core_1.char)("warehouse_id", { length: 36 }).references(() => warehouses_1.warehouses.id, {
        onDelete: "restrict",
    }),
    note: (0, mysql_core_1.text)("note"),
    unit_cost: (0, mysql_core_1.decimal)("unit_cost", { precision: 14, scale: 2 }),
    stocking_id: (0, mysql_core_1.char)("stocking_id", { length: 36 }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
