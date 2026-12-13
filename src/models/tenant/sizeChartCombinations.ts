import { mysqlTable, char, varchar, timestamp, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { sizeCharts } from "./sizeCharts";
import { values } from "./values";
import { measurementPoints } from "./measurementPoints";

export const sizeChartCombinations = mysqlTable(
  "size_chart_combinations",
  {
    id: char("id", { length: 36 })
      .primaryKey()
      .default(sql`(UUID())`),
    size_chart_id: char("size_chart_id", { length: 36 })
      .notNull()
      .references(() => sizeCharts.id, { onDelete: "cascade" }),
    size_value_id: char("size_value_id", { length: 36 })
      .notNull()
      .references(() => values.id, { onDelete: "cascade" }),
    measurement_point_id: char("measurement_point_id", { length: 36 })
      .notNull()
      .references(() => measurementPoints.id, { onDelete: "cascade" }),
    cm_value: varchar("cm_value", { length: 50 }),
    inch_value: varchar("inch_value", { length: 50 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    uniqueCell: uniqueIndex("uq_size_chart_cell").on(
      table.size_chart_id,
      table.size_value_id,
      table.measurement_point_id
    ),
  })
);

export const sizeChartCombinationsRelations = relations(sizeChartCombinations, ({ one }) => ({
  sizeChart: one(sizeCharts, {
    fields: [sizeChartCombinations.size_chart_id],
    references: [sizeCharts.id],
  }),
  sizeValue: one(values, {
    fields: [sizeChartCombinations.size_value_id],
    references: [values.id],
  }),
  measurementPoint: one(measurementPoints, {
    fields: [sizeChartCombinations.measurement_point_id],
    references: [measurementPoints.id],
  }),
}));
