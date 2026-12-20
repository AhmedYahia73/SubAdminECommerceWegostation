"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stockMovements = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const products_1 = require("./products");
const productValues_1 = require("./productValues");
const branches_1 = require("./branches");
const warehouses_1 = require("./warehouses");
const transfers_1 = require("./transfers");
exports.stockMovements = (0, mysql_core_1.mysqlTable)("stock_movement", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "cascade" }),
    product_value_id: (0, mysql_core_1.char)("product_value_id", { length: 36 }).references(() => productValues_1.productValues.id, {
        onDelete: "set null",
    }),
    type: (0, mysql_core_1.mysqlEnum)("type", ["sale", "purchase", "transfer", "waste", "adjustment"]).notNull(),
    direction: (0, mysql_core_1.mysqlEnum)("direction", ["in", "out"]),
    quantity: (0, mysql_core_1.decimal)("quantity", { precision: 14, scale: 3 }).notNull(),
    unit_price: (0, mysql_core_1.decimal)("unit_price", { precision: 14, scale: 2 }).default("0.00").notNull(),
    total: (0, mysql_core_1.decimal)("total", { precision: 14, scale: 2 }).default("0.00").notNull(),
    reference: (0, mysql_core_1.varchar)("reference", { length: 100 }).notNull(),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 }).references(() => branches_1.branches.id, {
        onDelete: "set null",
    }),
    warehouse_id: (0, mysql_core_1.char)("warehouse_id", { length: 36 }).references(() => warehouses_1.warehouses.id, {
        onDelete: "set null",
    }),
    from_branch_id: (0, mysql_core_1.char)("from_branch_id", { length: 36 }).references(() => branches_1.branches.id, {
        onDelete: "set null",
    }),
    from_warehouse_id: (0, mysql_core_1.char)("from_warehouse_id", { length: 36 }).references(() => warehouses_1.warehouses.id, {
        onDelete: "set null",
    }),
    to_branch_id: (0, mysql_core_1.char)("to_branch_id", { length: 36 }).references(() => branches_1.branches.id, {
        onDelete: "set null",
    }),
    to_warehouse_id: (0, mysql_core_1.char)("to_warehouse_id", { length: 36 }).references(() => warehouses_1.warehouses.id, {
        onDelete: "set null",
    }),
    transfer_id: (0, mysql_core_1.char)("transfer_id", { length: 36 }).references(() => transfers_1.transfers.id, {
        onDelete: "set null",
    }),
    party_type: (0, mysql_core_1.mysqlEnum)("party_type", ["customer", "supplier"]),
    party_id: (0, mysql_core_1.char)("party_id", { length: 36 }),
    party_name: (0, mysql_core_1.varchar)("party_name", { length: 255 }),
    note: (0, mysql_core_1.text)("note"),
    serials: (0, mysql_core_1.json)("serials").$type().notNull(),
    source_type: (0, mysql_core_1.varchar)("source_type", { length: 50 }).notNull(),
    source_id: (0, mysql_core_1.char)("source_id", { length: 36 }).notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
}, (table) => ({
    idxProductCreated: (0, mysql_core_1.index)("idx_stock_movement_product_created").on(table.product_id, table.createdAt),
    idxSource: (0, mysql_core_1.index)("idx_stock_movement_source").on(table.source_type, table.source_id),
}));
