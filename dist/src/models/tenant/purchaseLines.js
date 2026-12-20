"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.purchaseLines = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const purchases_1 = require("./purchases");
const products_1 = require("./products");
const productValues_1 = require("./productValues");
exports.purchaseLines = (0, mysql_core_1.mysqlTable)("purchase_line", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    purchase_id: (0, mysql_core_1.char)("purchase_id", { length: 36 })
        .notNull()
        .references(() => purchases_1.purchases.id, { onDelete: "cascade" }),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "restrict" }),
    product_value_id: (0, mysql_core_1.char)("product_value_id", { length: 36 }).references(() => productValues_1.productValues.id, {
        onDelete: "restrict",
    }),
    expiry_date: (0, mysql_core_1.date)("expiry_date"),
    quantity: (0, mysql_core_1.decimal)("quantity", { precision: 14, scale: 3 }).notNull(),
    cost: (0, mysql_core_1.decimal)("cost", { precision: 14, scale: 2 }).notNull(),
    discount: (0, mysql_core_1.decimal)("discount", { precision: 14, scale: 2 }).default("0.00").notNull(),
    tax: (0, mysql_core_1.decimal)("tax", { precision: 14, scale: 2 }).default("0.00").notNull(),
    net_cost: (0, mysql_core_1.decimal)("net_cost", { precision: 14, scale: 2 }).notNull(),
    subtotal: (0, mysql_core_1.decimal)("subtotal", { precision: 14, scale: 2 }).notNull(),
    serials: (0, mysql_core_1.json)("serials").$type().notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
}, (table) => ({
    idxProductCreated: (0, mysql_core_1.index)("idx_purchase_line_product_created").on(table.product_id, table.product_value_id, table.createdAt),
}));
