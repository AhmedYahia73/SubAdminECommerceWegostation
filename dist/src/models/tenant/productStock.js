"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.productStock = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const products_1 = require("./products");
const productValues_1 = require("./productValues");
const branches_1 = require("./branches");
const warehouses_1 = require("./warehouses");
// NOTE: `location_key` and `variant_key` generated columns + UNIQUE(product_id, variant_key, location_key)
// and CHECK(branch_id/warehouse_id) are defined in the canonical SQL table definition in tenantSchema.
exports.productStock = (0, mysql_core_1.mysqlTable)("product_stock", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "cascade" }),
    product_value_id: (0, mysql_core_1.char)("product_value_id", { length: 36 }).references(() => productValues_1.productValues.id, {
        onDelete: "cascade",
    }),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 }).references(() => branches_1.branches.id, {
        onDelete: "cascade",
    }),
    warehouse_id: (0, mysql_core_1.char)("warehouse_id", { length: 36 }).references(() => warehouses_1.warehouses.id, {
        onDelete: "cascade",
    }),
    quantity: (0, mysql_core_1.decimal)("quantity", { precision: 14, scale: 3 }).default("0.000").notNull(),
    showed_stock: (0, mysql_core_1.decimal)("showed_stock", { precision: 14, scale: 3 }),
    hide_stock: (0, mysql_core_1.decimal)("hide_stock", { precision: 14, scale: 3 }),
    last_cost: (0, mysql_core_1.decimal)("last_cost", { precision: 14, scale: 2 }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
