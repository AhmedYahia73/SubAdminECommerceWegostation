"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllMeasurementPoints = getAllMeasurementPoints;
exports.getMeasurementPointsSelection = getMeasurementPointsSelection;
exports.getMeasurementPointById = getMeasurementPointById;
exports.createMeasurementPoint = createMeasurementPoint;
exports.updateMeasurementPoint = updateMeasurementPoint;
exports.deleteMeasurementPoint = deleteMeasurementPoint;
exports.bulkDeleteMeasurementPoints = bulkDeleteMeasurementPoints;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pagination_1 = require("../../utils/pagination");
async function getAllMeasurementPoints(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const [countResult] = await db.select({ total: (0, drizzle_orm_1.sql) `count(*)` }).from(schema_1.measurementPoints);
    const total = Number(countResult?.total || 0);
    const list = await db.select().from(schema_1.measurementPoints).limit(limit).offset(offset);
    const formatted = list.map((item) => ({
        ...item,
        name: (0, localization_1.getLocalizedText)(item.name, lang),
        names: (0, localization_1.parseJsonIfNeeded)(item.name),
    }));
    return (0, response_1.SuccessResponse)(res, {
        measurement_points: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
async function getMeasurementPointsSelection(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const list = await db
        .select({
        id: schema_1.measurementPoints.id,
        name: schema_1.measurementPoints.name,
    })
        .from(schema_1.measurementPoints);
    const formatted = list.map((item) => ({
        id: item.id,
        name: (0, localization_1.getLocalizedText)(item.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { measurement_points: formatted }, 200);
}
async function getMeasurementPointById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = req.query.lang;
    const [row] = await db.select().from(schema_1.measurementPoints).where((0, drizzle_orm_1.eq)(schema_1.measurementPoints.id, id)).limit(1);
    if (!row)
        throw new Errors_1.NotFound("Measurement point not found");
    return (0, response_1.SuccessResponse)(res, {
        measurement_point: {
            ...row,
            name: (0, localization_1.parseJsonIfNeeded)(row.name),
            localized_name: (0, localization_1.getLocalizedText)(row.name, lang),
        },
    }, 200);
}
async function createMeasurementPoint(req, res) {
    const db = req.db;
    const { name } = req.body;
    await db.insert(schema_1.measurementPoints).values({ name });
    return (0, response_1.SuccessResponse)(res, { message: "Measurement point created successfully" }, 201);
}
async function updateMeasurementPoint(req, res) {
    const db = req.db;
    const { id } = req.params;
    const { name } = req.body;
    const [existing] = await db.select().from(schema_1.measurementPoints).where((0, drizzle_orm_1.eq)(schema_1.measurementPoints.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Measurement point not found");
    if (name !== undefined) {
        await db.update(schema_1.measurementPoints).set({ name }).where((0, drizzle_orm_1.eq)(schema_1.measurementPoints.id, id));
    }
    return (0, response_1.SuccessResponse)(res, { message: "Measurement point updated successfully" }, 200);
}
async function deleteMeasurementPoint(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.measurementPoints).where((0, drizzle_orm_1.eq)(schema_1.measurementPoints.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Measurement point not found");
    await db.delete(schema_1.measurementPoints).where((0, drizzle_orm_1.eq)(schema_1.measurementPoints.id, id));
    return (0, response_1.SuccessResponse)(res, { message: "Measurement point deleted successfully" }, 200);
}
async function bulkDeleteMeasurementPoints(req, res) {
    const db = req.db;
    const { ids } = req.body;
    await db.delete(schema_1.measurementPoints).where((0, drizzle_orm_1.inArray)(schema_1.measurementPoints.id, ids));
    return (0, response_1.SuccessResponse)(res, { message: "Measurement points deleted successfully" }, 200);
}
