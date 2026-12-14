import {
  mysqlTable,
  char,
  varchar,
  text,
  boolean,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const metaAds = mysqlTable("meta_ads", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  ad_account_id: varchar("ad_account_id", { length: 255 }).notNull(),
  access_token: text("access_token").notNull(),
  app_id: varchar("app_id", { length: 255 }),
  app_secret: text("app_secret"),
  pixel_id: varchar("pixel_id", { length: 255 }),
  api_version: varchar("api_version", { length: 20 }).notNull().default("v21.0"),
  status: boolean("status").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
