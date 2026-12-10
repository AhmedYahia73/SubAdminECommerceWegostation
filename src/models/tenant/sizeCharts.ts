import { mysqlTable, char, json, boolean, mysqlEnum, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { sizeChartCombinations } from "./sizeChartCombinations";

export const sizeCharts = mysqlTable("size_charts", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: json("name").$type<{ [key: string]: string }>().notNull(),
  description: json("description").$type<{ [key: string]: string }>(),
  images: json("images").$type<string[]>(),
  fit_type: mysqlEnum("fit_type", ["slim", "regular", "relaxed", "oversized"]),
  stretch_type: mysqlEnum("stretch_type", ["no_stretch", "slight_stretch", "medium_stretch", "high_stretch"]),
  has_inches: boolean("has_inches").default(false).notNull(),
  has_cm: boolean("has_cm").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const sizeChartsRelations = relations(sizeCharts, ({ many }) => ({
  combinations: many(sizeChartCombinations),
}));
