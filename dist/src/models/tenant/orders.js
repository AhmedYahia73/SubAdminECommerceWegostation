"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ordersRelations = exports.orders = exports.BOOSTA_SHIPPING_STATUSES = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const customers_1 = require("./customers");
const addresses_1 = require("./addresses");
const paymentMethods_1 = require("./paymentMethods");
const orderItems_1 = require("./orderItems");
exports.BOOSTA_SHIPPING_STATUSES = [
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
];
exports.orders = (0, mysql_core_1.mysqlTable)("orders", {
    id: (0, mysql_core_1.char)("id", { length: 36 })
        .primaryKey()
        .default((0, drizzle_orm_1.sql) `(UUID())`),
    order_number: (0, mysql_core_1.varchar)("order_number", { length: 50 }).notNull().unique(),
    price: (0, mysql_core_1.decimal)("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    discount: (0, mysql_core_1.decimal)("discount", { precision: 10, scale: 2 }).default("0.00").notNull(),
    tax: (0, mysql_core_1.decimal)("tax", { precision: 10, scale: 2 }).default("0.00").notNull(),
    final_price: (0, mysql_core_1.decimal)("final_price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    shiping_price: (0, mysql_core_1.decimal)("shiping_price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    payment_method_id: (0, mysql_core_1.char)("payment_method_id", { length: 36 }).references(() => paymentMethods_1.paymentMethods.id, { onDelete: "set null" }),
    payment_method: (0, mysql_core_1.varchar)("payment_method", { length: 100 }).default("manuel").notNull(),
    transaction_id: (0, mysql_core_1.varchar)("transaction_id", { length: 255 }),
    customer_name: (0, mysql_core_1.varchar)("customer_name", { length: 255 }),
    customer_phone: (0, mysql_core_1.varchar)("customer_phone", { length: 50 }),
    customer_id: (0, mysql_core_1.char)("customer_id", { length: 36 }).references(() => customers_1.customers.id, {
        onDelete: "set null",
    }),
    address_id: (0, mysql_core_1.char)("address_id", { length: 36 }).references(() => addresses_1.addresses.id, {
        onDelete: "restrict",
    }),
    type: (0, mysql_core_1.mysqlEnum)("type", ["online", "pos"]).default("online").notNull(),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 }),
    branch_name: (0, mysql_core_1.varchar)("branch_name", { length: 255 }),
    point_of_sale_id: (0, mysql_core_1.char)("point_of_sale_id", { length: 36 }),
    point_of_sale_name: (0, mysql_core_1.varchar)("point_of_sale_name", { length: 255 }),
    cashier_id: (0, mysql_core_1.char)("cashier_id", { length: 36 }),
    cashier_name: (0, mysql_core_1.varchar)("cashier_name", { length: 255 }),
    cashier_shift_id: (0, mysql_core_1.char)("cashier_shift_id", { length: 36 }),
    shift_id: (0, mysql_core_1.char)("shift_id", { length: 36 }),
    shift_name: (0, mysql_core_1.varchar)("shift_name", { length: 255 }),
    handled_by_cashier_id: (0, mysql_core_1.char)("handled_by_cashier_id", { length: 36 }),
    payment_status: (0, mysql_core_1.mysqlEnum)("payment_status", ["paid", "partial", "due"])
        .default("paid")
        .notNull(),
    paid_amount: (0, mysql_core_1.decimal)("paid_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
    due_amount: (0, mysql_core_1.decimal)("due_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
    interest_amount: (0, mysql_core_1.decimal)("interest_amount", { precision: 14, scale: 2 }).default("0.00").notNull(),
    installment_months: (0, mysql_core_1.int)("installment_months"),
    installment_down_payment: (0, mysql_core_1.decimal)("installment_down_payment", { precision: 14, scale: 2 }),
    installment_interest_rate: (0, mysql_core_1.decimal)("installment_interest_rate", { precision: 5, scale: 2 }),
    receipt: (0, mysql_core_1.varchar)("receipt", { length: 500 }),
    status: (0, mysql_core_1.mysqlEnum)("status", [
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
    reject_reason: (0, mysql_core_1.text)("reject_reason"),
    is_guest: (0, mysql_core_1.boolean)("is_guest").default(true).notNull(),
    shiping: (0, mysql_core_1.varchar)("shiping", { length: 255 }),
    shiping_status: (0, mysql_core_1.mysqlEnum)("shiping_status", exports.BOOSTA_SHIPPING_STATUSES),
    shipping_tracking_number: (0, mysql_core_1.varchar)("shipping_tracking_number", { length: 255 }),
    rate: (0, mysql_core_1.decimal)("rate", { precision: 3, scale: 2 }),
    comment: (0, mysql_core_1.text)("comment"),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
exports.ordersRelations = (0, drizzle_orm_1.relations)(exports.orders, ({ one, many }) => ({
    customer: one(customers_1.customers, {
        fields: [exports.orders.customer_id],
        references: [customers_1.customers.id],
    }),
    address: one(addresses_1.addresses, {
        fields: [exports.orders.address_id],
        references: [addresses_1.addresses.id],
    }),
    paymentMethod: one(paymentMethods_1.paymentMethods, {
        fields: [exports.orders.payment_method_id],
        references: [paymentMethods_1.paymentMethods.id],
    }),
    items: many(orderItems_1.orderItems),
}));
