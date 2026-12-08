import { mysqlTable, char, varchar, date, int, decimal, boolean, timestamp, mysqlEnum } from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { orders } from "./orders";
import { packages } from "./packages";
import { userOrders } from "./userOrders";
import { walletOrders } from "./walletOrders";

export const users = mysqlTable("users", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  subdomain: varchar("subdomain", { length: 255 }).notNull().unique(),
  phone: varchar("phone", { length: 50 }).notNull().unique(),
  password: varchar("password", { length: 255 }).notNull(),
  code: varchar("code", { length: 20 }),
  package_id: char("package_id", { length: 36 }).references(() => packages.id, {
    onDelete: "set null",
  }),
  orders_from: int("orders_from").notNull().default(0),
  orders_to: int("orders_to").default(0),
  orders: int("orders").notNull().default(0),
  upgrade_notified: boolean("upgrade_notified").notNull().default(false),
  wallet: decimal("wallet", { precision: 10, scale: 2 }).notNull().default("0.00"),
  start_date: date("start_date", { mode: "string" }),
  end_date: date("end_date", { mode: "string" }),
  date_blocked: date("date_blocked", { mode: "string" }),
  custom_domain: varchar("custom_domain", { length: 255 }).unique(),
  custom_domain_status: mysqlEnum("custom_domain_status", [
    "pending_dns",
    "active",
    "failed",
    "disabled",
  ]),
  custom_domain_ssl: boolean("custom_domain_ssl").notNull().default(false),
  custom_domain_created_at: timestamp("custom_domain_created_at"),
  custom_domain_verified_at: timestamp("custom_domain_verified_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  package: one(packages, {
    fields: [users.package_id],
    references: [packages.id],
  }),
  orders: many(orders),
  userOrders: many(userOrders),
  walletOrders: many(walletOrders),
}));
