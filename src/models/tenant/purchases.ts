import { mysqlTable, char, varchar, decimal, text, mysqlEnum, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { branches } from "./branches";
import { warehouses } from "./warehouses";
import { suppliers } from "./suppliers";

export const purchases = mysqlTable("purchase", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  reference: varchar("reference", { length: 30 }).notNull().unique(),
  branch_id: char("branch_id", { length: 36 }).references(() => branches.id, {
    onDelete: "restrict",
  }),
  warehouse_id: char("warehouse_id", { length: 36 }).references(() => warehouses.id, {
    onDelete: "restrict",
  }),
  supplier_id: char("supplier_id", { length: 36 })
    .notNull()
    .references(() => suppliers.id, { onDelete: "restrict" }),
  payment_type: mysqlEnum("payment_type", ["full", "partial", "later"]).notNull(),
  general_tax_rate: decimal("general_tax_rate", { precision: 5, scale: 2 }),
  general_discount: decimal("general_discount", { precision: 14, scale: 2 }).default("0.00").notNull(),
  shipping_cost: decimal("shipping_cost", { precision: 14, scale: 2 }).default("0.00").notNull(),
  items_total: decimal("items_total", { precision: 14, scale: 2 }).default("0.00").notNull(),
  general_tax_amount: decimal("general_tax_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
  grand_total: decimal("grand_total", { precision: 14, scale: 2 }).default("0.00").notNull(),
  paid_amount: decimal("paid_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
  receipt_image: varchar("receipt_image", { length: 500 }),
  note: text("note"),
  source: mysqlEnum("source", ["dashboard", "stocking"]).default("dashboard").notNull(),
  stocking_id: char("stocking_id", { length: 36 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
