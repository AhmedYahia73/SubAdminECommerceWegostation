import { mysqlTable, char, json, varchar, text, mysqlEnum, boolean, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const paymobTypeEnum = mysqlEnum("type", ["test", "live"]);

export const paymob = mysqlTable("paymob", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: json("name").$type<{ [key: string]: string }>().notNull(),
  logo: varchar("logo", { length: 500 }).notNull(),
  api_key: text("api_key").notNull(),
  iframe_id: varchar("iframe_id", { length: 255 }),
  integration_id: varchar("integration_id", { length: 255 }),
  wallet_integration_id: varchar("wallet_integration_id", { length: 255 }),
  wallet_name: json("wallet_name").$type<{ [key: string]: string }>(),
  wallet_logo: varchar("wallet_logo", { length: 500 }),
  wallet_status: boolean("wallet_status").notNull().default(true),
  hmac: text("hmac").notNull(),
  type: mysqlEnum("type", ["test", "live"]).notNull().default("test"),
  status: boolean("status").notNull().default(true),
  callback_url: varchar("callback_url", { length: 500 }).default("{subdomain}/api/paymob_callback"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
