import {
  mysqlTable,
  char,
  varchar,
  text,
  mysqlEnum,
  boolean,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const boostaEnvironmentEnum = mysqlEnum("environment", ["Staging", "Live"]);

export const boosta = mysqlTable("boosta", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  api_key: text("api_key").notNull(),
  business_location_id: varchar("business_location_id", { length: 255 }),
  webhook_secret: text("webhook_secret"),
  environment: mysqlEnum("environment", ["Staging", "Live"])
    .notNull()
    .default("Live"),
  status: boolean("status").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
