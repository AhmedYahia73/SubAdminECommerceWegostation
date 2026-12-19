import { mysqlTable, char, varchar, text, int, timestamp } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { addresses } from "./addresses";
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
  country: varchar("country", { length: 100 }),
  city: varchar("city", { length: 100 }),
  note: text("note"),
  group_id: char("group_id", { length: 36 }).references(() => customerGroups.id, {
    onDelete: "set null",
  }),
  order_num: int("order_num").default(0).notNull(),
  order_sum: int("order_sum").default(0).notNull(),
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
  addresses: many(addresses),
}));
