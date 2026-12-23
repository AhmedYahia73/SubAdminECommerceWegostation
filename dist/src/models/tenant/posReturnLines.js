"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.posReturnLines = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const posReturns_1 = require("./posReturns");
const orderItems_1 = require("./orderItems");
const products_1 = require("./products");
exports.posReturnLines = (0, mysql_core_1.mysqlTable)("pos_return_line", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    return_id: (0, mysql_core_1.char)("return_id", { length: 36 })
        .notNull()
        .references(() => posReturns_1.posReturns.id, { onDelete: "cascade" }),
    order_item_id: (0, mysql_core_1.char)("order_item_id", { length: 36 })
        .notNull()
        .references(() => orderItems_1.orderItems.id, { onDelete: "restrict" }),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "restrict" }),
    product_value_id: (0, mysql_core_1.char)("product_value_id", { length: 36 }),
    quantity: (0, mysql_core_1.decimal)("quantity", { precision: 14, scale: 3 }).notNull(),
    amount: (0, mysql_core_1.decimal)("amount", { precision: 14, scale: 2 }).notNull(),
    serials: (0, mysql_core_1.json)("serials").$type().notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
});
