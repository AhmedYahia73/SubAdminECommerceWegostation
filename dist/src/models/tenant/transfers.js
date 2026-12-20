"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.transfers = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const branches_1 = require("./branches");
const warehouses_1 = require("./warehouses");
exports.transfers = (0, mysql_core_1.mysqlTable)("transfer", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    reference: (0, mysql_core_1.varchar)("reference", { length: 30 }).notNull().unique(),
    from_branch_id: (0, mysql_core_1.char)("from_branch_id", { length: 36 }).references(() => branches_1.branches.id, {
        onDelete: "restrict",
    }),
    from_warehouse_id: (0, mysql_core_1.char)("from_warehouse_id", { length: 36 }).references(() => warehouses_1.warehouses.id, {
        onDelete: "restrict",
    }),
    to_branch_id: (0, mysql_core_1.char)("to_branch_id", { length: 36 }).references(() => branches_1.branches.id, {
        onDelete: "restrict",
    }),
    to_warehouse_id: (0, mysql_core_1.char)("to_warehouse_id", { length: 36 }).references(() => warehouses_1.warehouses.id, {
        onDelete: "restrict",
    }),
    reason: (0, mysql_core_1.text)("reason").notNull(),
    status: (0, mysql_core_1.mysqlEnum)("status", ["completed"]).default("completed").notNull(),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
});
