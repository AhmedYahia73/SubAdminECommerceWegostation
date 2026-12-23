import { mysqlTable, char, varchar, text, int, boolean, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { addresses } from "./addresses";
import { cities } from "./cities";
import { customerGroups } from "./customerGroups";

export const customers = mysqlTable("customer", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 50 }).notNull().unique(),
  whats_app: varchar("whats_app", { length: 50 }),
  email: varchar("email", { length: 255 }).unique(),
  address: varchar("address", { length: 255 }),
  city_id: char("city_id", { length: 36 }).references(() => cities.id, {
    onDelete: "set null",
  }),
  note: text("note"),
  group_id: char("group_id", { length: 36 }).references(() => customerGroups.id, {
    onDelete: "set null",
  }),
  order_num: int("order_num").default(0).notNull(),
  order_sum: int("order_sum").default(0).notNull(),
  allow_due: boolean("allow_due").default(false).notNull(),
  allow_installment: boolean("allow_installment").default(false).notNull(),
  image: varchar("image", { length: 500 }),
  password: varchar("password", { length: 255 }),
  code: varchar("code", { length: 20 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const customersRelations = relations(customers, ({ one, many }) => ({
  group: one(customerGroups, {
    fields: [customers.group_id],
    references: [customerGroups.id],
  }),
  city: one(cities, {
    fields: [customers.city_id],
    references: [cities.id],
  }),
  addresses: many(addresses),
}));
