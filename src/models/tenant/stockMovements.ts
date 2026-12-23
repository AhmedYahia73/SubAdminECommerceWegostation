import {
  mysqlTable,
  char,
  varchar,
  decimal,
  text,
  json,
  mysqlEnum,
  timestamp,
  index,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { products } from "./products";
import { productValues } from "./productValues";
import { branches } from "./branches";
import { warehouses } from "./warehouses";
import { transfers } from "./transfers";

export const stockMovements = mysqlTable(
  "stock_movement",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    product_id: char("product_id", { length: 36 })
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    product_value_id: char("product_value_id", { length: 36 }).references(() => productValues.id, {
      onDelete: "set null",
    }),
    type: mysqlEnum("type", ["sale", "purchase", "transfer", "waste", "adjustment", "return"]).notNull(),
    direction: mysqlEnum("direction", ["in", "out"]),
    quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
    unit_price: decimal("unit_price", { precision: 14, scale: 2 }).default("0.00").notNull(),
    total: decimal("total", { precision: 14, scale: 2 }).default("0.00").notNull(),
    reference: varchar("reference", { length: 100 }).notNull(),
    branch_id: char("branch_id", { length: 36 }).references(() => branches.id, {
      onDelete: "set null",
    }),
    warehouse_id: char("warehouse_id", { length: 36 }).references(() => warehouses.id, {
      onDelete: "set null",
    }),
    from_branch_id: char("from_branch_id", { length: 36 }).references(() => branches.id, {
      onDelete: "set null",
    }),
    from_warehouse_id: char("from_warehouse_id", { length: 36 }).references(() => warehouses.id, {
      onDelete: "set null",
    }),
    to_branch_id: char("to_branch_id", { length: 36 }).references(() => branches.id, {
      onDelete: "set null",
    }),
    to_warehouse_id: char("to_warehouse_id", { length: 36 }).references(() => warehouses.id, {
      onDelete: "set null",
    }),
    transfer_id: char("transfer_id", { length: 36 }).references(() => transfers.id, {
      onDelete: "set null",
    }),
    party_type: mysqlEnum("party_type", ["customer", "supplier"]),
    party_id: char("party_id", { length: 36 }),
    party_name: varchar("party_name", { length: 255 }),
    note: text("note"),
    serials: json("serials").$type<string[]>().notNull(),
    source_type: varchar("source_type", { length: 50 }).notNull(),
    source_id: char("source_id", { length: 36 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    idxProductCreated: index("idx_stock_movement_product_created").on(
      table.product_id,
      table.createdAt
    ),
    idxSource: index("idx_stock_movement_source").on(table.source_type, table.source_id),
  })
);
