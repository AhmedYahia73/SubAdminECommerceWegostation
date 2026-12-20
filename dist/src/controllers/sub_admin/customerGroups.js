"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listCustomerGroups = listCustomerGroups;
exports.selectCustomerGroups = selectCustomerGroups;
exports.getCustomerGroupById = getCustomerGroupById;
exports.createCustomerGroup = createCustomerGroup;
exports.updateCustomerGroup = updateCustomerGroup;
exports.deleteCustomerGroup = deleteCustomerGroup;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
async function formatGroup(db, row) {
    const members = await db
        .select({ id: schema_1.customers.id, name: schema_1.customers.name, phone: schema_1.customers.phone })
        .from(schema_1.customers)
        .where((0, drizzle_orm_1.eq)(schema_1.customers.group_id, row.id));
    return {
        id: row.id,
        name: row.name,
        status: row.status,
        customers: members,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function syncGroupMembers(db, groupId, customerIds) {
    const uniqueIds = Array.from(new Set(customerIds));
    if (uniqueIds.length > 0) {
        const found = await db
            .select({ id: schema_1.customers.id })
            .from(schema_1.customers)
            .where((0, drizzle_orm_1.inArray)(schema_1.customers.id, uniqueIds));
        if (found.length !== uniqueIds.length) {
            throw new Errors_1.BadRequest("One or more customerIds do not exist in this store");
        }
    }
    await db.update(schema_1.customers).set({ group_id: null }).where((0, drizzle_orm_1.eq)(schema_1.customers.group_id, groupId));
    if (uniqueIds.length > 0) {
        await db.update(schema_1.customers).set({ group_id: groupId }).where((0, drizzle_orm_1.inArray)(schema_1.customers.id, uniqueIds));
    }
}
async function listCustomerGroups(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const whereClause = search ? (0, drizzle_orm_1.like)(schema_1.customerGroups.name, `%${search}%`) : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.customerGroups)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.customerGroups)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.customerGroups.createdAt))
        .limit(limit)
        .offset(offset);
    const items = await Promise.all(rows.map((r) => formatGroup(db, r)));
    return (0, response_1.SuccessResponse)(res, { items, page, limit, total }, 200);
}
async function selectCustomerGroups(req, res) {
    const rows = await req.db
        .select({ id: schema_1.customerGroups.id, name: schema_1.customerGroups.name })
        .from(schema_1.customerGroups)
        .where((0, drizzle_orm_1.eq)(schema_1.customerGroups.status, "active"))
        .orderBy(schema_1.customerGroups.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function getCustomerGroupById(req, res) {
    const db = req.db;
    const [row] = await db
        .select()
        .from(schema_1.customerGroups)
        .where((0, drizzle_orm_1.eq)(schema_1.customerGroups.id, req.params.id))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Customer group not found");
    return (0, response_1.SuccessResponse)(res, await formatGroup(db, row), 200);
}
async function createCustomerGroup(req, res) {
    const db = req.db;
    const { name, status, customerIds = [] } = req.body;
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.customerGroups).values({ id, name, status });
    if (customerIds.length > 0) {
        await syncGroupMembers(db, id, customerIds);
    }
    const [created] = await db
        .select()
        .from(schema_1.customerGroups)
        .where((0, drizzle_orm_1.eq)(schema_1.customerGroups.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, await formatGroup(db, created), 201);
}
async function updateCustomerGroup(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db
        .select()
        .from(schema_1.customerGroups)
        .where((0, drizzle_orm_1.eq)(schema_1.customerGroups.id, id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Customer group not found");
    const { name, status, customerIds } = req.body;
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (status !== undefined)
        updateData.status = status;
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.customerGroups).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.customerGroups.id, id));
    }
    if (customerIds !== undefined) {
        await syncGroupMembers(db, id, customerIds);
    }
    const [updated] = await db
        .select()
        .from(schema_1.customerGroups)
        .where((0, drizzle_orm_1.eq)(schema_1.customerGroups.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, await formatGroup(db, updated), 200);
}
async function deleteCustomerGroup(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db
        .select()
        .from(schema_1.customerGroups)
        .where((0, drizzle_orm_1.eq)(schema_1.customerGroups.id, id))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Customer group not found");
    await db.update(schema_1.customers).set({ group_id: null }).where((0, drizzle_orm_1.eq)(schema_1.customers.group_id, id));
    await db.delete(schema_1.customerGroups).where((0, drizzle_orm_1.eq)(schema_1.customerGroups.id, id));
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
