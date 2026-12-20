"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listUnits = listUnits;
exports.selectUnits = selectUnits;
exports.getUnitById = getUnitById;
exports.createUnit = createUnit;
exports.updateUnit = updateUnit;
exports.deleteUnit = deleteUnit;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const helpers_1 = require("../../services/pos/helpers");
function formatUnit(row) {
    return {
        id: row.id,
        name: row.name,
        nameAr: row.name_ar,
        abbreviation: row.abbreviation,
        baseUnitId: row.base_unit_id ?? null,
        value: row.value !== null ? (0, helpers_1.toNum)(row.value) : null,
        operator: row.operator ?? null,
        note: row.note ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
async function validateUnitHierarchy(db, selfId, baseUnitId, value, operator) {
    if (!baseUnitId) {
        if (value != null || operator != null) {
            throw new Errors_1.BadRequest("value and operator must be null for a base unit");
        }
        return;
    }
    if (selfId && baseUnitId === selfId) {
        throw new Errors_1.BadRequest("A unit cannot reference itself as baseUnitId");
    }
    const [base] = await db.select().from(schema_1.units).where((0, drizzle_orm_1.eq)(schema_1.units.id, baseUnitId)).limit(1);
    if (!base)
        throw new Errors_1.BadRequest("baseUnitId not found");
    if (base.base_unit_id) {
        throw new Errors_1.BadRequest("Derived unit must reference a base unit, not another derived unit");
    }
    if (value == null || value <= 0 || !operator) {
        throw new Errors_1.BadRequest("value (> 0) and operator are required for a derived unit");
    }
}
async function listUnits(req, res) {
    const db = req.db;
    const { page, limit, offset, search } = (0, helpers_1.getListPagination)(req);
    const whereClause = search
        ? (0, drizzle_orm_1.or)((0, drizzle_orm_1.like)(schema_1.units.name, `%${search}%`), (0, drizzle_orm_1.like)(schema_1.units.name_ar, `%${search}%`))
        : undefined;
    const [countRow] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.units)
        .where(whereClause);
    const total = Number(countRow?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.units)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.desc)(schema_1.units.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, { items: rows.map(formatUnit), page, limit, total }, 200);
}
async function selectUnits(req, res) {
    const rows = await req.db
        .select({ id: schema_1.units.id, name: schema_1.units.name, nameAr: schema_1.units.name_ar })
        .from(schema_1.units)
        .orderBy(schema_1.units.name);
    return (0, response_1.SuccessResponse)(res, rows, 200);
}
async function getUnitById(req, res) {
    const [row] = await req.db.select().from(schema_1.units).where((0, drizzle_orm_1.eq)(schema_1.units.id, req.params.id)).limit(1);
    if (!row)
        throw new Errors_1.NotFound("Unit not found");
    return (0, response_1.SuccessResponse)(res, formatUnit(row), 200);
}
async function createUnit(req, res) {
    const db = req.db;
    const { name, nameAr, abbreviation, baseUnitId = null, value = null, operator = null, note = null } = req.body;
    await validateUnitHierarchy(db, null, baseUnitId, value, operator);
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.units).values({
        id,
        name,
        name_ar: nameAr,
        abbreviation,
        base_unit_id: baseUnitId,
        value: value !== null ? (0, helpers_1.toDecimalStr)(value, 4) : null,
        operator,
        note,
    });
    const [created] = await db.select().from(schema_1.units).where((0, drizzle_orm_1.eq)(schema_1.units.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, formatUnit(created), 201);
}
async function updateUnit(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.units).where((0, drizzle_orm_1.eq)(schema_1.units.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Unit not found");
    const nextBase = req.body.baseUnitId !== undefined ? req.body.baseUnitId : existing.base_unit_id;
    const nextVal = req.body.value !== undefined
        ? req.body.value
        : existing.value !== null
            ? (0, helpers_1.toNum)(existing.value)
            : null;
    const nextOp = req.body.operator !== undefined ? req.body.operator : existing.operator;
    await validateUnitHierarchy(db, id, nextBase, nextVal, nextOp);
    const updateData = {};
    if (req.body.name !== undefined)
        updateData.name = req.body.name;
    if (req.body.nameAr !== undefined)
        updateData.name_ar = req.body.nameAr;
    if (req.body.abbreviation !== undefined)
        updateData.abbreviation = req.body.abbreviation;
    if (req.body.baseUnitId !== undefined)
        updateData.base_unit_id = nextBase;
    if (req.body.value !== undefined) {
        updateData.value = req.body.value !== null ? (0, helpers_1.toDecimalStr)(req.body.value, 4) : null;
    }
    if (req.body.operator !== undefined)
        updateData.operator = req.body.operator;
    if (req.body.note !== undefined)
        updateData.note = req.body.note;
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.units).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.units.id, id));
    }
    const [updated] = await db.select().from(schema_1.units).where((0, drizzle_orm_1.eq)(schema_1.units.id, id)).limit(1);
    return (0, response_1.SuccessResponse)(res, formatUnit(updated), 200);
}
async function deleteUnit(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.units).where((0, drizzle_orm_1.eq)(schema_1.units.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Unit not found");
    const [usedProduct] = await db
        .select({ id: schema_1.products.id })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.eq)(schema_1.products.unit_id, id))
        .limit(1);
    if (usedProduct)
        throw new Errors_1.ConflictError("Cannot delete unit used by a product");
    const [derived] = await db
        .select({ id: schema_1.units.id })
        .from(schema_1.units)
        .where((0, drizzle_orm_1.eq)(schema_1.units.base_unit_id, id))
        .limit(1);
    if (derived)
        throw new Errors_1.ConflictError("Cannot delete base unit referenced by derived units");
    await db.delete(schema_1.units).where((0, drizzle_orm_1.eq)(schema_1.units.id, id));
    return (0, response_1.SuccessResponse)(res, { deleted: true }, 200);
}
