"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.popups = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const products_1 = require("./products");
const categories_1 = require("./categories");
const discounts_1 = require("./discounts");
exports.popups = (0, mysql_core_1.mysqlTable)("popup", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    image: (0, mysql_core_1.json)("image").$type().notNull(),
    type: (0, mysql_core_1.mysqlEnum)("type", ["link", "product", "category", "discount", "without"])
        .default("link")
        .notNull(),
    link: (0, mysql_core_1.varchar)("link", { length: 500 }),
    product_id: (0, mysql_core_1.char)("product_id", { length: 36 }).references(() => products_1.products.id, {
        onDelete: "cascade",
    }),
    category_id: (0, mysql_core_1.char)("category_id", { length: 36 }).references(() => categories_1.categories.id, {
        onDelete: "cascade",
    }),
    discount_id: (0, mysql_core_1.char)("discount_id", { length: 36 }).references(() => discounts_1.discounts.id, {
        onDelete: "cascade",
    }),
    name: (0, mysql_core_1.json)("name").$type().notNull(),
    description: (0, mysql_core_1.json)("description").$type(),
    start_date: (0, mysql_core_1.date)("start_date", { mode: "string" }),
    end_date: (0, mysql_core_1.date)("end_date", { mode: "string" }),
    status: (0, mysql_core_1.boolean)("status").default(true).notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
