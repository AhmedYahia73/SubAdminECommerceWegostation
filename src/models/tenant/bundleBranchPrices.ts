import {
  mysqlTable,
  char,
  decimal,
  boolean,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { bundles } from "./bundles";
import { branches } from "./branches";

export const bundleBranchPrices = mysqlTable(
  "bundle_branch_price",
  {
    id: char("id", { length: 36 }).primaryKey().default(sql`(UUID())`),
    bundle_id: char("bundle_id", { length: 36 })
      .notNull()
      .references(() => bundles.id, { onDelete: "cascade" }),
    branch_id: char("branch_id", { length: 36 })
      .notNull()
      .references(() => branches.id, { onDelete: "cascade" }),
    price: decimal("price", { precision: 14, scale: 2 }).notNull(),
    active: boolean("active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    uniqBundleBranch: uniqueIndex("uq_bundle_branch_price").on(
      table.bundle_id,
      table.branch_id
    ),
  })
);
