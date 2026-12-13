"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sizeChartsRelations = exports.sizeCharts = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const sizeChartCombinations_1 = require("./sizeChartCombinations");
exports.sizeCharts = (0, mysql_core_1.mysqlTable)("size_charts", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    name: (0, mysql_core_1.json)("name").$type().notNull(),
    description: (0, mysql_core_1.json)("description").$type(),
    images: (0, mysql_core_1.json)("images").$type(),
    fit_type: (0, mysql_core_1.mysqlEnum)("fit_type", ["slim", "regular", "relaxed", "oversized"]),
    stretch_type: (0, mysql_core_1.mysqlEnum)("stretch_type", ["no_stretch", "slight_stretch", "medium_stretch", "high_stretch"]),
    has_inches: (0, mysql_core_1.boolean)("has_inches").default(false).notNull(),
    has_cm: (0, mysql_core_1.boolean)("has_cm").default(true).notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.sizeChartsRelations = (0, drizzle_orm_1.relations)(exports.sizeCharts, ({ many }) => ({
    combinations: many(sizeChartCombinations_1.sizeChartCombinations),
}));
