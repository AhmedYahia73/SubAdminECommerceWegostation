import { mysqlTable, char, decimal, mysqlEnum, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { branches } from "./branches";
import { warehouses } from "./warehouses";
import { suppliers } from "./suppliers";

export const stockings = mysqlTable("stocking", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  type: mysqlEnum("type", ["full", "partial"]).notNull(),
  branch_id: char("branch_id", { length: 36 }).references(() => branches.id, {
    onDelete: "restrict",
  }),
  warehouse_id: char("warehouse_id", { length: 36 }).references(() => warehouses.id, {
    onDelete: "restrict",
  }),
  showed_stock: decimal("showed_stock", { precision: 14, scale: 3 }),
  hide_stock: decimal("hide_stock", { precision: 14, scale: 3 }),
  supplier_id: char("supplier_id", { length: 36 }).references(() => suppliers.id, {
    onDelete: "restrict",
  }),
  purchase_id: char("purchase_id", { length: 36 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
