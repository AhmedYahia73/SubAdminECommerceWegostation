"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.orderItemsRelations = exports.orderItems = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const orders_1 = require("./orders");
const products_1 = require("./products");
const productValues_1 = require("./productValues");
const bundles_1 = require("./bundles");
exports.orderItems = (0, mysql_core_1.mysqlTable)("order_items", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    order_id: (0, mysql_core_1.char)("order_id", { length: 36 })
        .notNull()
        .references(() => orders_1.orders.id, { onDelete: "cascade" }),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .references(() => products_1.products.id, { onDelete: "cascade" }),
    product_value_id: (0, mysql_core_1.char)("product_value_id", { length: 36 })
        .references(() => productValues_1.productValues.id, { onDelete: "set null" }),
    bundle_id: (0, mysql_core_1.char)("bundle_id", { length: 36 })
        .references(() => bundles_1.bundles.id, { onDelete: "set null" }),
    value_ids: (0, mysql_core_1.json)("value_ids").$type().notNull(),
    quantity: (0, mysql_core_1.int)("quantity").default(1).notNull(),
    price: (0, mysql_core_1.decimal)("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    discount: (0, mysql_core_1.decimal)("discount", { precision: 10, scale: 2 }).default("0.00").notNull(),
    tax: (0, mysql_core_1.decimal)("tax", { precision: 10, scale: 2 }).default("0.00").notNull(),
    final_price: (0, mysql_core_1.decimal)("final_price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.orderItemsRelations = (0, drizzle_orm_1.relations)(exports.orderItems, ({ one }) => ({
    order: one(orders_1.orders, {
        fields: [exports.orderItems.order_id],
        references: [orders_1.orders.id],
    }),
    product: one(products_1.products, {
        fields: [exports.orderItems.product_id],
        references: [products_1.products.id],
    }),
    bundle: one(bundles_1.bundles, {
        fields: [exports.orderItems.bundle_id],
        references: [bundles_1.bundles.id],
    }),
}));
