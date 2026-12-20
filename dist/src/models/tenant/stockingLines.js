"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stockingLines = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const stockings_1 = require("./stockings");
const products_1 = require("./products");
const productValues_1 = require("./productValues");
exports.stockingLines = (0, mysql_core_1.mysqlTable)("stocking_line", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    stocking_id: (0, mysql_core_1.char)("stocking_id", { length: 36 })
        .notNull()
        .references(() => stockings_1.stockings.id, { onDelete: "cascade" }),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "restrict" }),
    product_value_id: (0, mysql_core_1.char)("product_value_id", { length: 36 }).references(() => productValues_1.productValues.id, {
        onDelete: "restrict",
    }),
    system_qty: (0, mysql_core_1.decimal)("system_qty", { precision: 14, scale: 3 }).notNull(),
    counted_qty: (0, mysql_core_1.decimal)("counted_qty", { precision: 14, scale: 3 }).notNull(),
    difference: (0, mysql_core_1.decimal)("difference", { precision: 14, scale: 3 }).notNull(),
    adjustment: (0, mysql_core_1.mysqlEnum)("adjustment", ["none", "purchase", "edit", "waste"]).notNull(),
    note: (0, mysql_core_1.text)("note"),
    cost: (0, mysql_core_1.decimal)("cost", { precision: 14, scale: 2 }),
    serials: (0, mysql_core_1.json)("serials").$type().notNull(),
    purchase_line_id: (0, mysql_core_1.char)("purchase_line_id", { length: 36 }),
    wasted_product_id: (0, mysql_core_1.char)("wasted_product_id", { length: 36 }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
});
