import { mysqlTable, char, json, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const measurementPoints = mysqlTable("measurement_points", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: json("name").$type<{ [key: string]: string }>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
