"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cashierShifts = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const pointsOfSale_1 = require("./pointsOfSale");
const shifts_1 = require("./shifts");
exports.cashierShifts = (0, mysql_core_1.mysqlTable)("cashier_shift", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    point_of_sale_id: (0, mysql_core_1.char)("point_of_sale_id", { length: 36 })
        .notNull()
        .references(() => pointsOfSale_1.pointsOfSale.id, { onDelete: "restrict" }),
    point_of_sale_name: (0, mysql_core_1.varchar)("point_of_sale_name", { length: 255 }).notNull(),
    shift_id: (0, mysql_core_1.char)("shift_id", { length: 36 }).references(() => shifts_1.shifts.id, { onDelete: "set null" }),
    shift_name: (0, mysql_core_1.varchar)("shift_name", { length: 255 }),
    start_time: (0, mysql_core_1.datetime)("start_time").notNull(),
    end_time: (0, mysql_core_1.datetime)("end_time"),
    starting_balance: (0, mysql_core_1.decimal)("starting_balance", { precision: 14, scale: 2 })
        .default("0.00")
        .notNull(),
    returns_balance: (0, mysql_core_1.decimal)("returns_balance", { precision: 14, scale: 2 })
        .default("0.00")
        .notNull(),
    expenses_balance: (0, mysql_core_1.decimal)("expenses_balance", { precision: 14, scale: 2 })
        .default("0.00")
        .notNull(),
    balance: (0, mysql_core_1.decimal)("balance", { precision: 14, scale: 2 }),
    cash_collected: (0, mysql_core_1.decimal)("cash_collected", { precision: 14, scale: 2 }),
    cash_gap: (0, mysql_core_1.decimal)("cash_gap", { precision: 14, scale: 2 }),
    closed_by: (0, mysql_core_1.mysqlEnum)("closed_by", ["cashier"]),
    handover_notified_at: (0, mysql_core_1.datetime)("handover_notified_at"),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
    updatedAt: (0, mysql_core_1.timestamp)("updated_at").defaultNow().onUpdateNow().notNull(),
});
