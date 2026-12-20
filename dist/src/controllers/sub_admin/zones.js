"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllZones = getAllZones;
exports.getZoneLists = getZoneLists;
exports.getZonesSelection = getZonesSelection;
exports.getZoneById = getZoneById;
exports.createZone = createZone;
exports.updateZone = updateZone;
exports.deleteZone = deleteZone;
exports.bulkDeleteZones = bulkDeleteZones;
const schema_1 = require("../../models/schema");
const drizzle_orm_1 = require("drizzle-orm");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const pagination_1 = require("../../utils/pagination");
const search_1 = require("../../utils/search");
const localization_1 = require("../../utils/localization");
const cascadeDeleteService_1 = require("../../services/cascadeDeleteService");
async function getAllZones(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const search = (0, search_1.extractSearchTerm)(req);
    const whereCondition = (0, search_1.buildJsonSearchCondition)([schema_1.zones.name, schema_1.cities.name], search);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.zones)
        .leftJoin(schema_1.cities, (0, drizzle_orm_1.eq)(schema_1.zones.city_id, schema_1.cities.id))
        .where(whereCondition);
    const total = Number(countResult?.total || 0);
    const list = await db
        .select({
        id: schema_1.zones.id,
        name: schema_1.zones.name,
        city_id: schema_1.zones.city_id,
        city_name: schema_1.cities.name,
        price: schema_1.zones.price,
        status: schema_1.zones.status,
        createdAt: schema_1.zones.createdAt,
        updatedAt: schema_1.zones.updatedAt,
    })
        .from(schema_1.zones)
        .leftJoin(schema_1.cities, (0, drizzle_orm_1.eq)(schema_1.zones.city_id, schema_1.cities.id))
        .where(whereCondition)
        .limit(limit)
        .offset(offset);
    const formatted = list.map((item) => ({
        ...item,
        price: Number(item.price),
        name: (0, localization_1.parseJsonIfNeeded)(item.name),
        city_name: (0, localization_1.getLocalizedText)(item.city_name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, {
        zones: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
async function getZoneLists(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const citiesRaw = await db
        .select({
        id: schema_1.cities.id,
        name: schema_1.cities.name,
    })
        .from(schema_1.cities)
        .where((0, drizzle_orm_1.eq)(schema_1.cities.status, true));
    const citiesList = citiesRaw.map((c) => ({
        id: c.id,
        name: (0, localization_1.getLocalizedText)(c.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { cities: citiesList }, 200);
}
async function getZonesSelection(req, res) {
    const db = req.db;
    const list = await db
        .select({
        id: schema_1.zones.id,
        name: schema_1.zones.name,
        city_id: schema_1.zones.city_id,
        price: schema_1.zones.price,
    })
        .from(schema_1.zones)
        .where((0, drizzle_orm_1.eq)(schema_1.zones.status, true));
    const formatted = list.map((item) => ({
        id: item.id,
        name: (0, localization_1.getSelectionName)(item.name),
        city_id: item.city_id,
        price: Number(item.price),
    }));
    return (0, response_1.SuccessResponse)(res, { zones: formatted }, 200);
}
async function getZoneById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const row = await db.select().from(schema_1.zones).where((0, drizzle_orm_1.eq)(schema_1.zones.id, id)).limit(1);
    if (!row[0])
        throw new Errors_1.NotFound("Zone not found");
    return (0, response_1.SuccessResponse)(res, {
        zone: {
            ...row[0],
            price: Number(row[0].price),
            name: (0, localization_1.parseJsonIfNeeded)(row[0].name),
        },
    }, 200);
}
async function createZone(req, res) {
    const db = req.db;
    const { name, city_id, price, status } = req.body;
    const cityExists = await db.select({ id: schema_1.cities.id }).from(schema_1.cities).where((0, drizzle_orm_1.eq)(schema_1.cities.id, city_id)).limit(1);
    if (!cityExists[0])
        throw new Errors_1.NotFound("City not found");
    await db.insert(schema_1.zones).values({
        name,
        city_id,
        price: Number(price).toFixed(2),
        status: status !== undefined ? status : true,
    });
    return (0, response_1.SuccessResponse)(res, { message: "Zone created successfully" }, 201);
}
async function updateZone(req, res) {
    const db = req.db;
    const { id } = req.params;
    const { name, city_id, price, status } = req.body;
    const existing = await db.select().from(schema_1.zones).where((0, drizzle_orm_1.eq)(schema_1.zones.id, id)).limit(1);
    if (!existing[0])
        throw new Errors_1.NotFound("Zone not found");
    if (city_id) {
        const cityExists = await db.select({ id: schema_1.cities.id }).from(schema_1.cities).where((0, drizzle_orm_1.eq)(schema_1.cities.id, city_id)).limit(1);
        if (!cityExists[0])
            throw new Errors_1.NotFound("City not found");
    }
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (city_id !== undefined)
        updateData.city_id = city_id;
    if (price !== undefined)
        updateData.price = Number(price).toFixed(2);
    if (status !== undefined)
        updateData.status = status;
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.zones).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.zones.id, id));
    }
    return (0, response_1.SuccessResponse)(res, { message: "Zone updated successfully" }, 200);
}
async function deleteZone(req, res) {
    const db = req.db;
    const { id } = req.params;
    const deleteChildren = (0, cascadeDeleteService_1.shouldDeleteChildren)(req);
    const deletedCount = await (0, cascadeDeleteService_1.deleteZonesWithDependencies)(db, [id], deleteChildren);
    if (deletedCount === 0)
        throw new Errors_1.NotFound("Zone not found");
    return (0, response_1.SuccessResponse)(res, { message: "Zone deleted successfully" }, 200);
}
async function bulkDeleteZones(req, res) {
    const db = req.db;
    const { ids } = req.body;
    const deleteChildren = (0, cascadeDeleteService_1.shouldDeleteChildren)(req);
    const deletedCount = await (0, cascadeDeleteService_1.deleteZonesWithDependencies)(db, ids, deleteChildren);
    if (deletedCount === 0) {
        return (0, response_1.SuccessResponse)(res, { message: "No matching zones found", deletedCount: 0 }, 200);
    }
    return (0, response_1.SuccessResponse)(res, {
        message: `${deletedCount} zone(s) deleted successfully`,
        deletedCount,
    }, 200);
}
