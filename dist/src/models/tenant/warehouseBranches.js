"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.warehouseBranches = void 0;
const mysql_core_1 = require("drizzle-orm/mysql-core");
const drizzle_orm_1 = require("drizzle-orm");
const warehouses_1 = require("./warehouses");
const branches_1 = require("./branches");
exports.warehouseBranches = (0, mysql_core_1.mysqlTable)("warehouse_branch", {
    id: (0, mysql_core_1.char)("id", { length: 36 }).primaryKey().default((0, drizzle_orm_1.sql) `(UUID())`),
    warehouse_id: (0, mysql_core_1.char)("warehouse_id", { length: 36 })
        .notNull()
        .references(() => warehouses_1.warehouses.id, { onDelete: "cascade" }),
    branch_id: (0, mysql_core_1.char)("branch_id", { length: 36 })
        .notNull()
        .references(() => branches_1.branches.id, { onDelete: "cascade" }),
    createdAt: (0, mysql_core_1.timestamp)("created_at").defaultNow().notNull(),
}, (table) => ({
    uniqWarehouseBranch: (0, mysql_core_1.uniqueIndex)("uq_warehouse_branch").on(table.warehouse_id, table.branch_id),
}));
