import { mysqlTable, char, varchar, text, json, boolean, timestamp, index } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const notifications = mysqlTable(
  "notifications",
  {
    id: char("id", { length: 36 })
      .primaryKey()
      .default(sql`(UUID())`),
    type: varchar("type", { length: 50 }).default("general").notNull(),
    dedupe_key: varchar("dedupe_key", { length: 191 }),
    body: text("body").notNull(),
    meta: json("meta").$type<Record<string, unknown> | null>(),
    is_read: boolean("is_read").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    idxDedupeKey: index("idx_notifications_dedupe_key").on(table.dedupe_key),
    idxType: index("idx_notifications_type").on(table.type),
  })
);
