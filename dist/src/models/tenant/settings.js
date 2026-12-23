"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.settings = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.settings = (0, mysql_core_1.mysqlTable)("settings", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    whatsapp: (0, mysql_core_1.varchar)("whatsapp", { length: 255 }),
    instagram: (0, mysql_core_1.varchar)("instagram", { length: 500 }),
    tiktok: (0, mysql_core_1.varchar)("tiktok", { length: 500 }),
    facebook: (0, mysql_core_1.varchar)("facebook", { length: 500 }),
    brand_name: (0, mysql_core_1.json)("brand_name").$type(),
    logo: (0, mysql_core_1.varchar)("logo", { length: 500 }),
    lat: (0, mysql_core_1.decimal)("lat", { precision: 10, scale: 8 }),
    lng: (0, mysql_core_1.decimal)("lng", { precision: 11, scale: 8 }),
    address: (0, mysql_core_1.text)("address"),
    review_active: (0, mysql_core_1.boolean)("review_active").default(false).notNull(),
    stock_purchase: (0, mysql_core_1.boolean)("stock_purchase").default(false).notNull(),
    online_with_pos: (0, mysql_core_1.boolean)("online_with_pos").default(false).notNull(),
    installment_interest_rate: (0, mysql_core_1.decimal)("installment_interest_rate", { precision: 5, scale: 2 })
        .default("0.00")
        .notNull(),
    installment_min_down_payment_percent: (0, mysql_core_1.decimal)("installment_min_down_payment_percent", {
        precision: 5,
        scale: 2,
    })
        .default("0.00")
        .notNull(),
    installment_max_months: (0, mysql_core_1.int)("installment_max_months").default(12).notNull(),
    api_key: (0, mysql_core_1.varchar)("api_key", { length: 128 }),
    currency: (0, mysql_core_1.varchar)("currency", { length: 20 }).default("EGP").notNull(),
    primaryColor: (0, mysql_core_1.varchar)("primary_color", { length: 50 }).notNull(),
    secondaryColor: (0, mysql_core_1.varchar)("secondary_color", { length: 50 }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
