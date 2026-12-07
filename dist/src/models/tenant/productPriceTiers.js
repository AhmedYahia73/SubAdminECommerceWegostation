"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.productPriceTiersRelations = exports.productPriceTiers = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const products_1 = require("./products");
const productValues_1 = require("./productValues");
exports.productPriceTiers = (0, mysql_core_1.mysqlTable)("product_price_tiers", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "cascade" }),
    product_value_id: (0, mysql_core_1.char)("product_value_id", { length: 36 }).references(() => productValues_1.productValues.id, { onDelete: "cascade" }),
    quantity: (0, mysql_core_1.int)("quantity").notNull(),
    price: (0, mysql_core_1.decimal)("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.productPriceTiersRelations = (0, drizzle_orm_1.relations)(exports.productPriceTiers, ({ one }) => ({
    product: one(products_1.products, {
        fields: [exports.productPriceTiers.product_id],
        references: [products_1.products.id],
    }),
    productValue: one(productValues_1.productValues, {
        fields: [exports.productPriceTiers.product_value_id],
        references: [productValues_1.productValues.id],
    }),
}));
