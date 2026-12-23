import { mysqlTable, char, varchar, text, json, decimal, boolean, int, timestamp } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export const settings = mysqlTable("settings", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  whatsapp: varchar("whatsapp", { length: 255 }),
  instagram: varchar("instagram", { length: 500 }),
  tiktok: varchar("tiktok", { length: 500 }),
  facebook: varchar("facebook", { length: 500 }),
  brand_name: json("brand_name").$type<{ [key: string]: string }>(),
  logo: varchar("logo", { length: 500 }),
  lat: decimal("lat", { precision: 10, scale: 8 }),
  lng: decimal("lng", { precision: 11, scale: 8 }),
  address: text("address"),
  review_active: boolean("review_active").default(false).notNull(),
  stock_purchase: boolean("stock_purchase").default(false).notNull(),
  online_with_pos: boolean("online_with_pos").default(false).notNull(),
  installment_interest_rate: decimal("installment_interest_rate", { precision: 5, scale: 2 })
    .default("0.00")
    .notNull(),
  installment_min_down_payment_percent: decimal("installment_min_down_payment_percent", {
    precision: 5,
    scale: 2,
  })
    .default("0.00")
    .notNull(),
  installment_max_months: int("installment_max_months").default(12).notNull(),
  api_key: varchar("api_key", { length: 128 }),
  currency: varchar("currency", { length: 20 }).default("EGP").notNull(),
  primaryColor: varchar("primary_color", { length: 50 }).notNull(),
  secondaryColor: varchar("secondary_color", { length: 50 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
