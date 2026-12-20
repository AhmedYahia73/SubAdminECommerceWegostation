"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.purchases = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const branches_1 = require("./branches");
const warehouses_1 = require("./warehouses");
const suppliers_1 = require("./suppliers");
exports.purchases = (0, mysql_core_1.mysqlTable)("purchase", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    reference: (0, mysql_core_1.varchar)("reference", { length: 30 }).notNull().unique(),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 }).references(() => branches_1.branches.id, {
        onDelete: "restrict",
    }),
    warehouse_id: (0, mysql_core_1.char)("warehouse_id", { length: 36 }).references(() => warehouses_1.warehouses.id, {
        onDelete: "restrict",
    }),
    supplier_id: (0, mysql_core_1.char)("supplier_id", { length: 36 })
        .notNull()
        .references(() => suppliers_1.suppliers.id, { onDelete: "restrict" }),
    payment_type: (0, mysql_core_1.mysqlEnum)("payment_type", ["full", "partial", "later"]).notNull(),
    general_tax_rate: (0, mysql_core_1.decimal)("general_tax_rate", { precision: 5, scale: 2 }),
    general_discount: (0, mysql_core_1.decimal)("general_discount", { precision: 14, scale: 2 }).default("0.00").notNull(),
    shipping_cost: (0, mysql_core_1.decimal)("shipping_cost", { precision: 14, scale: 2 }).default("0.00").notNull(),
    items_total: (0, mysql_core_1.decimal)("items_total", { precision: 14, scale: 2 }).default("0.00").notNull(),
    general_tax_amount: (0, mysql_core_1.decimal)("general_tax_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
    grand_total: (0, mysql_core_1.decimal)("grand_total", { precision: 14, scale: 2 }).default("0.00").notNull(),
    paid_amount: (0, mysql_core_1.decimal)("paid_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
    receipt_image: (0, mysql_core_1.varchar)("receipt_image", { length: 500 }),
    note: (0, mysql_core_1.text)("note"),
    source: (0, mysql_core_1.mysqlEnum)("source", ["dashboard", "stocking"]).default("dashboard").notNull(),
    stocking_id: (0, mysql_core_1.char)("stocking_id", { length: 36 }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
