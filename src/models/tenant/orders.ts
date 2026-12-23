import {
  mysqlTable,
  char,
  decimal,
  int,
  varchar,
  text,
  boolean,
  mysqlEnum,
  timestamp,
} from "drizzle-orm/mysql-core";
import { sql, relations } from "drizzle-orm";
import { customers } from "./customers";
import { addresses } from "./addresses";
import { paymentMethods } from "./paymentMethods";
import { orderItems } from "./orderItems";

export const BOOSTA_SHIPPING_STATUSES = [
  "pickup_requested",
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "awaiting_action",
  "unsuccessful",
  "returned",
  "cancelled",
  "exception",
] as const;

export type BoostaShippingStatus = (typeof BOOSTA_SHIPPING_STATUSES)[number];

export const orders = mysqlTable("orders", {
  id: char("id", { length: 36 })
    .primaryKey()
    .default(sql`(UUID())`),
  order_number: varchar("order_number", { length: 50 }).notNull().unique(),
  price: decimal("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  discount: decimal("discount", { precision: 10, scale: 2 }).default("0.00").notNull(),
  tax: decimal("tax", { precision: 10, scale: 2 }).default("0.00").notNull(),
  final_price: decimal("final_price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  shiping_price: decimal("shiping_price", { precision: 10, scale: 2 }).default("0.00").notNull(),
  payment_method_id: char("payment_method_id", { length: 36 }).references(
    () => paymentMethods.id,
    { onDelete: "set null" }
  ),
  payment_method: varchar("payment_method", { length: 100 }).default("manuel").notNull(),
  transaction_id: varchar("transaction_id", { length: 255 }),
  customer_name: varchar("customer_name", { length: 255 }),
  customer_phone: varchar("customer_phone", { length: 50 }),
  customer_id: char("customer_id", { length: 36 }).references(() => customers.id, {
    onDelete: "set null",
  }),
  address_id: char("address_id", { length: 36 }).references(() => addresses.id, {
    onDelete: "restrict",
  }),
  type: mysqlEnum("type", ["online", "pos"]).default("online").notNull(),
  branch_id: char("branch_id", { length: 36 }),
  branch_name: varchar("branch_name", { length: 255 }),
  point_of_sale_id: char("point_of_sale_id", { length: 36 }),
  point_of_sale_name: varchar("point_of_sale_name", { length: 255 }),
  cashier_id: char("cashier_id", { length: 36 }),
  cashier_name: varchar("cashier_name", { length: 255 }),
  cashier_shift_id: char("cashier_shift_id", { length: 36 }),
  shift_id: char("shift_id", { length: 36 }),
  shift_name: varchar("shift_name", { length: 255 }),
  handled_by_cashier_id: char("handled_by_cashier_id", { length: 36 }),
  payment_status: mysqlEnum("payment_status", ["paid", "partial", "due"])
    .default("paid")
    .notNull(),
  paid_amount: decimal("paid_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
  due_amount: decimal("due_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
  interest_amount: decimal("interest_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
  installment_months: int("installment_months"),
  installment_down_payment: decimal("installment_down_payment", { precision: 14, scale: 2 }),
  installment_interest_rate: decimal("installment_interest_rate", { precision: 5, scale: 2 }),
  receipt: varchar("receipt", { length: 500 }),
  status: mysqlEnum("status", [
    "pending",
    "confirmed",
    "approve",
    "reject",
    "faild",
    "canceled",
    "returned",
    "out_for_deliver",
    "delivered",
  ])
    .default("pending")
    .notNull(),
  reject_reason: text("reject_reason"),
  is_guest: boolean("is_guest").default(true).notNull(),
  shiping: varchar("shiping", { length: 255 }),
  shiping_status: mysqlEnum("shiping_status", BOOSTA_SHIPPING_STATUSES),
  shipping_tracking_number: varchar("shipping_tracking_number", { length: 255 }),
  rate: decimal("rate", { precision: 3, scale: 2 }),
  comment: text("comment"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orders.customer_id],
    references: [customers.id],
  }),
  address: one(addresses, {
    fields: [orders.address_id],
    references: [addresses.id],
  }),
  paymentMethod: one(paymentMethods, {
    fields: [orders.payment_method_id],
    references: [paymentMethods.id],
  }),
  items: many(orderItems),
}));
