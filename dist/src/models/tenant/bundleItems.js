"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bundleItemsRelations = exports.bundleItems = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const bundles_1 = require("./bundles");
const products_1 = require("./products");
exports.bundleItems = (0, mysql_core_1.mysqlTable)("bundle_items", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    bundle_id: (0, mysql_core_1.char)("bundle_id", { length: 36 })
        .notNull()
        .references(() => bundles_1.bundles.id, { onDelete: "cascade" }),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "cascade" }),
    values_ids: (0, mysql_core_1.json)("values_ids").$type().notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.bundleItemsRelations = (0, drizzle_orm_1.relations)(exports.bundleItems, ({ one }) => ({
    bundle: one(bundles_1.bundles, {
        fields: [exports.bundleItems.bundle_id],
        references: [bundles_1.bundles.id],
    }),
    product: one(products_1.products, {
        fields: [exports.bundleItems.product_id],
        references: [products_1.products.id],
    }),
}));
