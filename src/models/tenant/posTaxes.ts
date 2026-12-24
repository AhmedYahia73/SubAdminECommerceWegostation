import {
  mysqlTable,
  char,
  json,
  mysqlEnum,
  decimal,
  boolean,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const posTaxes = mysqlTable("pos_tax", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  name: json("name").$type<{ [key: string]: string }>().notNull(),
  type: mysqlEnum("type", ["percentage", "value"]).notNull(),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  branch_ids: json("branch_ids").$type<string[]>().notNull(),
  product_ids: json("product_ids").$type<string[]>().notNull(),
  bundle_ids: json("bundle_ids").$type<string[]>().notNull(),
  status: boolean("status").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
