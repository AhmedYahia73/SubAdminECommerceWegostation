"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.productBranchPrices = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const products_1 = require("./products");
const branches_1 = require("./branches");
exports.productBranchPrices = (0, mysql_core_1.mysqlTable)("product_branch_price", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "cascade" }),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 })
        .notNull()
        .references(() => branches_1.branches.id, { onDelete: "cascade" }),
    price: (0, mysql_core_1.decimal)("price", { precision: 14, scale: 2 }).default("0.00").notNull(),
    active: (0, mysql_core_1.boolean)("active").default(true).notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
    uniqProductBranch: (0, mysql_core_1.uniqueIndex)("uq_product_branch_price").on(table.product_id, table.branch_id),
}));
