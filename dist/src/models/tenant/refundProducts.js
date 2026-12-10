"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.refundProductsRelations = exports.refundProducts = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const refunds_1 = require("./refunds");
const products_1 = require("./products");
const bundles_1 = require("./bundles");
exports.refundProducts = (0, mysql_core_1.mysqlTable)("refund_products", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    refund_id: (0, mysql_core_1.char)("refund_id", { length: 36 })
        .notNull()
        .references(() => refunds_1.refunds.id, { onDelete: "cascade" }),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .references(() => products_1.products.id, { onDelete: "cascade" }),
    bundle_id: (0, mysql_core_1.char)("bundle_id", { length: 36 })
        .references(() => bundles_1.bundles.id, { onDelete: "set null" }),
    values_ids: (0, mysql_core_1.json)("values_ids").$type().notNull(),
    quantity: (0, mysql_core_1.int)("quantity").default(1).notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.refundProductsRelations = (0, drizzle_orm_1.relations)(exports.refundProducts, ({ one }) => ({
    refund: one(refunds_1.refunds, {
        fields: [exports.refundProducts.refund_id],
        references: [refunds_1.refunds.id],
    }),
    product: one(products_1.products, {
        fields: [exports.refundProducts.product_id],
        references: [products_1.products.id],
    }),
    bundle: one(bundles_1.bundles, {
        fields: [exports.refundProducts.bundle_id],
        references: [bundles_1.bundles.id],
    }),
}));
