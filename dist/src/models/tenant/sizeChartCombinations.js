"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sizeChartCombinationsRelations = exports.sizeChartCombinations = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const sizeCharts_1 = require("./sizeCharts");
const values_1 = require("./values");
const measurementPoints_1 = require("./measurementPoints");
exports.sizeChartCombinations = (0, mysql_core_1.mysqlTable)("size_chart_combinations", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    size_chart_id: (0, mysql_core_1.char)("size_chart_id", { length: 36 })
        .notNull()
        .references(() => sizeCharts_1.sizeCharts.id, { onDelete: "cascade" }),
    size_value_id: (0, mysql_core_1.char)("size_value_id", { length: 36 })
        .notNull()
        .references(() => values_1.values.id, { onDelete: "cascade" }),
    measurement_point_id: (0, mysql_core_1.char)("measurement_point_id", { length: 36 })
        .notNull()
        .references(() => measurementPoints_1.measurementPoints.id, { onDelete: "cascade" }),
    cm_value: (0, mysql_core_1.varchar)("cm_value", { length: 50 }),
    inch_value: (0, mysql_core_1.varchar)("inch_value", { length: 50 }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
}, (table) => ({
    uniqueCell: (0, mysql_core_1.uniqueIndex)("uq_size_chart_cell").on(table.size_chart_id, table.size_value_id, table.measurement_point_id),
}));
exports.sizeChartCombinationsRelations = (0, drizzle_orm_1.relations)(exports.sizeChartCombinations, ({ one }) => ({
    sizeChart: one(sizeCharts_1.sizeCharts, {
        fields: [exports.sizeChartCombinations.size_chart_id],
        references: [sizeCharts_1.sizeCharts.id],
    }),
    sizeValue: one(values_1.values, {
        fields: [exports.sizeChartCombinations.size_value_id],
        references: [values_1.values.id],
    }),
    measurementPoint: one(measurementPoints_1.measurementPoints, {
        fields: [exports.sizeChartCombinations.measurement_point_id],
        references: [measurementPoints_1.measurementPoints.id],
    }),
}));
