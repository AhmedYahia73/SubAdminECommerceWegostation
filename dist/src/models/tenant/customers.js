"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.customersRelations = exports.customers = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const addresses_1 = require("./addresses");
const cities_1 = require("./cities");
const customerGroups_1 = require("./customerGroups");
exports.customers = (0, mysql_core_1.mysqlTable)("customer", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull(),
    phone: (0, mysql_core_1.varchar)("phone", { length: 50 }).notNull().unique(),
    whats_app: (0, mysql_core_1.varchar)("whats_app", { length: 50 }),
    email: (0, mysql_core_1.varchar)("email", { length: 255 }).unique(),
    address: (0, mysql_core_1.varchar)("address", { length: 255 }),
    city_id: (0, mysql_core_1.char)("city_id", { length: 36 }).references(() => cities_1.cities.id, {
        onDelete: "set null",
    }),
    note: (0, mysql_core_1.text)("note"),
    group_id: (0, mysql_core_1.char)("group_id", { length: 36 }).references(() => customerGroups_1.customerGroups.id, {
        onDelete: "set null",
    }),
    order_num: (0, mysql_core_1.int)("order_num").default(0).notNull(),
    order_sum: (0, mysql_core_1.int)("order_sum").default(0).notNull(),
    allow_due: (0, mysql_core_1.boolean)("allow_due").default(false).notNull(),
    allow_installment: (0, mysql_core_1.boolean)("allow_installment").default(false).notNull(),
    image: (0, mysql_core_1.varchar)("image", { length: 500 }),
    password: (0, mysql_core_1.varchar)("password", { length: 255 }),
    code: (0, mysql_core_1.varchar)("code", { length: 20 }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.customersRelations = (0, drizzle_orm_1.relations)(exports.customers, ({ one, many }) => ({
    group: one(customerGroups_1.customerGroups, {
        fields: [exports.customers.group_id],
        references: [customerGroups_1.customerGroups.id],
    }),
    city: one(cities_1.cities, {
        fields: [exports.customers.city_id],
        references: [cities_1.cities.id],
    }),
    addresses: many(addresses_1.addresses),
}));
