import { mysqlTable, char, timestamp, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { warehouses } from "./warehouses";
import { branches } from "./branches";

export const warehouseBranches = mysqlTable(
  "warehouse_branch",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    warehouse_id: char("warehouse_id", { length: 36 })
      .notNull()
      .references(() => warehouses.id, { onDelete: "cascade" }),
    branch_id: char("branch_id", { length: 36 })
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    uniqWarehouseBranch: uniqueIndex("uq_warehouse_branch").on(
      table.warehouse_id,
      table.branch_id
    ),
  })
);
