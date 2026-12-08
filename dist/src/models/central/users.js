"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.usersRelations = exports.users = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const orders_1 = require("./orders");
const packages_1 = require("./packages");
const userOrders_1 = require("./userOrders");
const walletOrders_1 = require("./walletOrders");
exports.users = (0, mysql_core_1.mysqlTable)("users", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.varchar)("name", { length: 255 }).notNull(),
    email: (0, mysql_core_1.varchar)("email", { length: 255 }).notNull().unique(),
    subdomain: (0, mysql_core_1.varchar)("subdomain", { length: 255 }).notNull().unique(),
    phone: (0, mysql_core_1.varchar)("phone", { length: 50 }).notNull().unique(),
    password: (0, mysql_core_1.varchar)("password", { length: 255 }).notNull(),
    code: (0, mysql_core_1.varchar)("code", { length: 20 }),
    package_id: (0, mysql_core_1.char)("package_id", { length: 36 }).references(() => packages_1.packages.id, {
        onDelete: "set null",
    }),
    orders_from: (0, mysql_core_1.int)("orders_from").notNull().default(0),
    orders_to: (0, mysql_core_1.int)("orders_to").default(0),
    orders: (0, mysql_core_1.int)("orders").notNull().default(0),
    upgrade_notified: (0, mysql_core_1.boolean)("upgrade_notified").notNull().default(false),
    wallet: (0, mysql_core_1.decimal)("wallet", { precision: 10, scale: 2 }).notNull().default("0.00"),
    start_date: (0, mysql_core_1.date)("start_date", { mode: "string" }),
    end_date: (0, mysql_core_1.date)("end_date", { mode: "string" }),
    date_blocked: (0, mysql_core_1.date)("date_blocked", { mode: "string" }),
    custom_domain: (0, mysql_core_1.varchar)("custom_domain", { length: 255 }).unique(),
    custom_domain_status: (0, mysql_core_1.mysqlEnum)("custom_domain_status", [
        "pending_dns",
        "active",
        "failed",
        "disabled",
    ]),
    custom_domain_ssl: (0, mysql_core_1.boolean)("custom_domain_ssl").notNull().default(false),
    custom_domain_created_at: (0, mysql_core_1.timestamp)("custom_domain_created_at"),
    custom_domain_verified_at: (0, mysql_core_1.timestamp)("custom_domain_verified_at"),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.usersRelations = (0, drizzle_orm_1.relations)(exports.users, ({ one, many }) => ({
    package: one(packages_1.packages, {
        fields: [exports.users.package_id],
        references: [packages_1.packages.id],
    }),
    orders: many(orders_1.orders),
    userOrders: many(userOrders_1.userOrders),
    walletOrders: many(walletOrders_1.walletOrders),
}));
