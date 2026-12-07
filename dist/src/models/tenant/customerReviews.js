"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.customerReviewsRelations = exports.customerReviews = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const products_1 = require("./products");
const customers_1 = require("./customers");
exports.customerReviews = (0, mysql_core_1.mysqlTable)("customer_review", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "cascade" }),
    customer_id: (0, mysql_core_1.char)("customer_id", { length: 36 })
        .notNull()
        .references(() => customers_1.customers.id, { onDelete: "cascade" }),
    rate: (0, mysql_core_1.decimal)("rate", { precision: 3, scale: 2 }).notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.customerReviewsRelations = (0, drizzle_orm_1.relations)(exports.customerReviews, ({ one }) => ({
    product: one(products_1.products, {
        fields: [exports.customerReviews.product_id],
        references: [products_1.products.id],
    }),
    customer: one(customers_1.customers, {
        fields: [exports.customerReviews.customer_id],
        references: [customers_1.customers.id],
    }),
}));
