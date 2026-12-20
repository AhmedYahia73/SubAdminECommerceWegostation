"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listShifts = listShifts;
exports.selectShifts = selectShifts;
exports.getShiftById = getShiftById;
exports.createShift = createShift;
exports.updateShift = updateShift;
exports.deleteShift = deleteShift;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
function toHHMM(raw) {
    const s = String(raw || "");
    return s.length >= 5 ? s.slice(0, 5) : s;
}
function formatShift(row) {
    return {
        id: row.id,
        name: row.name,
        startTime: toHHMM(row.start_time),
        maxStartTime: toHHMM(row.max_start_time),
        endTime: toHHMM(row.end_time),
        status: row.status,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function listShifts(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const whereClause = search ? (0, drizzle_orm_1.like)(schema_1.shifts.name, `%${search}%`) : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.shifts)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.shifts)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.shifts.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, { items: rows.map(formatShift), page, limit, total }, 200);
}
async function selectShifts(req, res) {
    const rows = await req.db
        .select({ id: schema_1.shifts.id, name: schema_1.shifts.name })
        .from(schema_1.shifts)
        .where((0, drizzle_orm_1.eq)(schema_1.shifts.status, "active"))
        .orderBy(schema_1.shifts.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function getShiftById(req, res) {
    const [row] = await req.db.select().from(schema_1.shifts).where((0, drizzle_orm_1.eq)(schema_1.shifts.id, req.params.id)).limit(1);
    if (!row)
        throw new Errors_1.NotFound("Shift not found");
    return (0, response_1.SuccessResponse)(res, formatShift(row), 200);
}
async function createShift(req, res) {
    const db = req.db;
    const { name, startTime, maxStartTime, endTime, status } = req.body;
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.shifts).values({
        id,
        name,
        start_time: `${startTime}:00`,
        max_start_time: `${maxStartTime}:00`,
        end_time: `${endTime}:00`,
        status,
    });
    const [created] = await db.select().from(schema_1.shifts).where((0, drizzle_orm_1.eq)(schema_1.shifts.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, formatShift(created), 201);
}
async function updateShift(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.shifts).where((0, drizzle_orm_1.eq)(schema_1.shifts.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Shift not found");
    const updateData = {};
    if (req.body.name !== undefined)
        updateData.name = req.body.name;
    if (req.body.startTime !== undefined)
        updateData.start_time = `${req.body.startTime}:00`;
    if (req.body.maxStartTime !== undefined)
        updateData.max_start_time = `${req.body.maxStartTime}:00`;
    if (req.body.endTime !== undefined)
        updateData.end_time = `${req.body.endTime}:00`;
    if (req.body.status !== undefined)
        updateData.status = req.body.status;
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.shifts).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.shifts.id, id));
    }
    const [updated] = await db.select().from(schema_1.shifts).where((0, drizzle_orm_1.eq)(schema_1.shifts.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, formatShift(updated), 200);
}
async function deleteShift(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.shifts).where((0, drizzle_orm_1.eq)(schema_1.shifts.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Shift not found");
    const [c] = await db
        .select({ id: schema_1.cashiers.id })
        .from(schema_1.cashiers)
        .where((0, drizzle_orm_1.eq)(schema_1.cashiers.shift_id, id))
        .limit(1);
    if (c)
        throw new Errors_1.ConflictError("Cannot delete shift assigned to a cashier");
    await db.delete(schema_1.shifts).where((0, drizzle_orm_1.eq)(schema_1.shifts.id, id));
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
