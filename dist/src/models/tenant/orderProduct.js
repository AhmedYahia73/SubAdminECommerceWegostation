"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.orderProductRelations = exports.orderProduct = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const products_1 = require("./products");
const bundles_1 = require("./bundles");
const orderCart_1 = require("./orderCart");
exports.orderProduct = (0, mysql_core_1.mysqlTable)("order_product", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    order_cart_id: (0, mysql_core_1.char)("order_cart_id", { length: 36 })
        .notNull()
        .references(() => orderCart_1.orderCart.id, { onDelete: "cascade" }),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .references(() => products_1.products.id, { onDelete: "cascade" }),
    bundle_id: (0, mysql_core_1.char)("bundle_id", { length: 36 })
        .references(() => bundles_1.bundles.id, { onDelete: "cascade" }),
    value_ids: (0, mysql_core_1.json)("value_ids").$type().notNull(),
    quantity: (0, mysql_core_1.int)("quantity").default(1).notNull(),
    price: (0, mysql_core_1.decimal)("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    discount: (0, mysql_core_1.decimal)("discount", { precision: 10, scale: 2 }).default("0.00").notNull(),
    tax: (0, mysql_core_1.decimal)("tax", { precision: 10, scale: 2 }).default("0.00").notNull(),
    final_price: (0, mysql_core_1.decimal)("final_price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.orderProductRelations = (0, drizzle_orm_1.relations)(exports.orderProduct, ({ one }) => ({
    orderCart: one(orderCart_1.orderCart, {
        fields: [exports.orderProduct.order_cart_id],
        references: [orderCart_1.orderCart.id],
    }),
    product: one(products_1.products, {
        fields: [exports.orderProduct.product_id],
        references: [products_1.products.id],
    }),
    bundle: one(bundles_1.bundles, {
        fields: [exports.orderProduct.bundle_id],
        references: [bundles_1.bundles.id],
    }),
}));
