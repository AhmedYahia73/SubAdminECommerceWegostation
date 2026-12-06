import { mysqlTable, char, json, varchar, boolean, decimal, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { taxes } from "./taxes";
import { bundleItems } from "./bundleItems";

export const bundles = mysqlTable("bundles", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: json("name").$type<{ [key: string]: string }>().notNull(),
  description: json("description").$type<{ [key: string]: string }>(),
  image: varchar("image", { length: 500 }).notNull(),
  gallery: json("gallery").$type<string[]>(),
  price: decimal("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  status: boolean("status").default(true).notNull(),
  tax_id: char("tax_id", { length: 36 }).references(() => taxes.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const bundlesRelations = relations(bundles, ({ one, many }) => ({
  tax: one(taxes, {
    fields: [bundles.tax_id],
    references: [taxes.id],
  }),
  items: many(bundleItems),
}));
