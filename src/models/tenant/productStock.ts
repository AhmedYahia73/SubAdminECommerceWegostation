import { mysqlTable, char, decimal, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { products } from "./products";
import { productValues } from "./productValues";
import { branches } from "./branches";
import { warehouses } from "./warehouses";

// NOTE: `location_key` and `variant_key` generated columns + UNIQUE(product_id, variant_key, location_key)
// and CHECK(branch_id/warehouse_id) are defined in the canonical SQL table definition in tenantSchema.
export const productStock = mysqlTable("product_stock", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  product_id: char("product_id", { length: 36 })
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  product_value_id: char("product_value_id", { length: 36 }).references(() => productValues.id, {
    onDelete: "cascade",
  }),
  branch_id: char("branch_id", { length: 36 }).references(() => branches.id, {
    onDelete: "cascade",
  }),
  warehouse_id: char("warehouse_id", { length: 36 }).references(() => warehouses.id, {
    onDelete: "cascade",
  }),
  quantity: decimal("quantity", { precision: 14, scale: 3 }).default("0.000").notNull(),
  showed_stock: decimal("showed_stock", { precision: 14, scale: 3 }),
  hide_stock: decimal("hide_stock", { precision: 14, scale: 3 }),
  last_cost: decimal("last_cost", { precision: 14, scale: 2 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
