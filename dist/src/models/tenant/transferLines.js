"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.transferLines = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const transfers_1 = require("./transfers");
const products_1 = require("./products");
const productValues_1 = require("./productValues");
exports.transferLines = (0, mysql_core_1.mysqlTable)("transfer_line", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    transfer_id: (0, mysql_core_1.char)("transfer_id", { length: 36 })
        .notNull()
        .references(() => transfers_1.transfers.id, { onDelete: "cascade" }),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 })
        .notNull()
        .references(() => products_1.products.id, { onDelete: "restrict" }),
    product_value_id: (0, mysql_core_1.char)("product_value_id", { length: 36 }).references(() => productValues_1.productValues.id, {
        onDelete: "restrict",
    }),
    quantity: (0, mysql_core_1.decimal)("quantity", { precision: 14, scale: 3 }).notNull(),
    unit_cost: (0, mysql_core_1.decimal)("unit_cost", { precision: 14, scale: 2 }),
    serials: (0, mysql_core_1.json)("serials").$type().notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
});
