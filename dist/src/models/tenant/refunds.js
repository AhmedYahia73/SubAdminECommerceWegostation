"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.refundsRelations = exports.refunds = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const orders_1 = require("./orders");
const customers_1 = require("./customers");
const refundProducts_1 = require("./refundProducts");
exports.refunds = (0, mysql_core_1.mysqlTable)("refunds", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    order_id: (0, mysql_core_1.char)("order_id", { length: 36 })
        .notNull()
        .references(() => orders_1.orders.id, { onDelete: "cascade" }),
    customer_id: (0, mysql_core_1.char)("customer_id", { length: 36 }).references(() => customers_1.customers.id, {
        onDelete: "set null",
    }),
    is_guest: (0, mysql_core_1.boolean)("is_guest").default(false).notNull(),
    final_price: (0, mysql_core_1.decimal)("final_price", { precision: 10, scale: 2 })
        .default("0.00")
        .notNull(),
    reject_reason: (0, mysql_core_1.text)("reject_reason"),
    reasons: (0, mysql_core_1.text)("reasons"),
    status: (0, mysql_core_1.mysqlEnum)("status", ["pending", "approve", "reject"])
        .default("pending")
        .notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.refundsRelations = (0, drizzle_orm_1.relations)(exports.refunds, ({ one, many }) => ({
    order: one(orders_1.orders, {
        fields: [exports.refunds.order_id],
        references: [orders_1.orders.id],
    }),
    customer: one(customers_1.customers, {
        fields: [exports.refunds.customer_id],
        references: [customers_1.customers.id],
    }),
    items: many(refundProducts_1.refundProducts),
}));
