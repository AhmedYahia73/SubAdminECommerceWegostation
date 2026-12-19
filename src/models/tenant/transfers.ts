import { mysqlTable, char, varchar, text, mysqlEnum, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { branches } from "./branches";
import { warehouses } from "./warehouses";

export const transfers = mysqlTable("transfer", {
  id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
  reference: varchar("reference", { length: 30 }).notNull().unique(),
  from_branch_id: char("from_branch_id", { length: 36 }).references(() => branches.id, {
    onDelete: "restrict",
  }),
  from_warehouse_id: char("from_warehouse_id", { length: 36 }).references(() => warehouses.id, {
    onDelete: "restrict",
  }),
  to_branch_id: char("to_branch_id", { length: 36 }).references(() => branches.id, {
    onDelete: "restrict",
  }),
  to_warehouse_id: char("to_warehouse_id", { length: 36 }).references(() => warehouses.id, {
    onDelete: "restrict",
  }),
  reason: text("reason").notNull(),
  status: mysqlEnum("status", ["completed"]).default("completed").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
