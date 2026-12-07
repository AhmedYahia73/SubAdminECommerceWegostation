"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bundlesRelations = exports.bundles = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const taxes_1 = require("./taxes");
const bundleItems_1 = require("./bundleItems");
exports.bundles = (0, mysql_core_1.mysqlTable)("bundles", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.json)("name").$type().notNull(),
    description: (0, mysql_core_1.json)("description").$type(),
    image: (0, mysql_core_1.varchar)("image", { length: 500 }).notNull(),
    gallery: (0, mysql_core_1.json)("gallery").$type(),
    price: (0, mysql_core_1.decimal)("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    status: (0, mysql_core_1.boolean)("status").default(true).notNull(),
    tax_id: (0, mysql_core_1.char)("tax_id", { length: 36 }).references(() => taxes_1.taxes.id, { onDelete: "set null" }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.bundlesRelations = (0, drizzle_orm_1.relations)(exports.bundles, ({ one, many }) => ({
    tax: one(taxes_1.taxes, {
        fields: [exports.bundles.tax_id],
        references: [taxes_1.taxes.id],
    }),
    items: many(bundleItems_1.bundleItems),
}));
