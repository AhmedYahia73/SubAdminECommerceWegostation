"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.productBranchPriceValues = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const productBranchPrices_1 = require("./productBranchPrices");
const productValues_1 = require("./productValues");
exports.productBranchPriceValues = (0, mysql_core_1.mysqlTable)("product_branch_price_value", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    product_branch_price_id: (0, mysql_core_1.char)("product_branch_price_id", { length: 36 })
        .notNull()
        .references(() => productBranchPrices_1.productBranchPrices.id, { onDelete: "cascade" }),
    product_value_id: (0, mysql_core_1.char)("product_value_id", { length: 36 })
        .notNull()
        .references(() => productValues_1.productValues.id, { onDelete: "cascade" }),
    price: (0, mysql_core_1.decimal)("price", { precision: 14, scale: 2 }).default("0.00").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
    uniqBranchPriceValue: (0, mysql_core_1.uniqueIndex)("uq_branch_price_value").on(table.product_branch_price_id, table.product_value_id),
}));
