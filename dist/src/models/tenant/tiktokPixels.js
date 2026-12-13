"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tiktokPixels = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
exports.tiktokPixels = (0, mysql_core_1.mysqlTable)("tiktok_pixels", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    pixel_id: (0, mysql_core_1.varchar)("pixel_id", { length: 255 }).notNull(),
    access_token: (0, mysql_core_1.varchar)("access_token", { length: 500 }),
    status: (0, mysql_core_1.boolean)("status").notNull().default(true),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
