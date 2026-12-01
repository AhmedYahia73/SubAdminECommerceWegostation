"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.orderCartRelations = exports.orderCart = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const customers_1 = require("./customers");
const orderProduct_1 = require("./orderProduct");
exports.orderCart = (0, mysql_core_1.mysqlTable)("order_cart", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    price: (0, mysql_core_1.decimal)("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    discount: (0, mysql_core_1.decimal)("discount", { precision: 10, scale: 2 }).default("0.00").notNull(),
    tax: (0, mysql_core_1.decimal)("tax", { precision: 10, scale: 2 }).default("0.00").notNull(),
    final_price: (0, mysql_core_1.decimal)("final_price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    customer_id: (0, mysql_core_1.char)("customer_id", { length: 36 }).references(() => customers_1.customers.id, {
        onDelete: "set null",
    }),
    unique_key: (0, mysql_core_1.varchar)("unique_key", { length: 255 }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.orderCartRelations = (0, drizzle_orm_1.relations)(exports.orderCart, ({ one, many }) => ({
    customer: one(customers_1.customers, {
        fields: [exports.orderCart.customer_id],
        references: [customers_1.customers.id],
    }),
    items: many(orderProduct_1.orderProduct),
}));
