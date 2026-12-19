import { mysqlTable, char, varchar, mysqlEnum, timestamp, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { products } from "./products";
import { productValues } from "./productValues";
import { branches } from "./branches";
import { warehouses } from "./warehouses";

export const productSerials = mysqlTable(
  "product_serial",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    product_id: char("product_id", { length: 36 })
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    product_value_id: char("product_value_id", { length: 36 }).references(() => productValues.id, {
      onDelete: "cascade",
    }),
    serial: varchar("serial", { length: 191 }).notNull(),
    branch_id: char("branch_id", { length: 36 }).references(() => branches.id, {
      onDelete: "set null",
    }),
    warehouse_id: char("warehouse_id", { length: 36 }).references(() => warehouses.id, {
      onDelete: "set null",
    }),
    status: mysqlEnum("status", ["in_stock", "sold", "wasted"]).default("in_stock").notNull(),
    purchase_line_id: char("purchase_line_id", { length: 36 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    uniqProductSerial: uniqueIndex("uq_product_serial").on(table.product_id, table.serial),
  })
);
