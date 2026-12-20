"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllSizeCharts = getAllSizeCharts;
exports.getSizeChartLists = getSizeChartLists;
exports.getSizeChartsSelection = getSizeChartsSelection;
exports.getSizeChartById = getSizeChartById;
exports.createSizeChart = createSizeChart;
exports.updateSizeChart = updateSizeChart;
exports.deleteSizeChart = deleteSizeChart;
exports.bulkDeleteSizeCharts = bulkDeleteSizeCharts;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const imageService_1 = require("../../services/imageService");
const pagination_1 = require("../../utils/pagination");
const search_1 = require("../../utils/search");
const sizeChartService_1 = require("../../services/sizeChartService");
const FIT_TYPES = ["slim", "regular", "relaxed", "oversized"];
const STRETCH_TYPES = ["no_stretch", "slight_stretch", "medium_stretch", "high_stretch"];
async function getAllSizeCharts(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const search = (0, search_1.extractSearchTerm)(req);
    const whereCondition = (0, search_1.buildJsonSearchCondition)([schema_1.sizeCharts.name, schema_1.sizeCharts.description], search);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.sizeCharts)
        .where(whereCondition);
    const total = Number(countResult?.total || 0);
    const list = await db
        .select()
        .from(schema_1.sizeCharts)
        .where(whereCondition)
        .limit(limit)
        .offset(offset);
    const formatted = list.map((item) => {
        const parsedImages = (0, localization_1.parseJsonIfNeeded)(item.images);
        return {
            ...item,
            name: (0, localization_1.getLocalizedText)(item.name, lang),
            names: (0, localization_1.parseJsonIfNeeded)(item.name),
            description: item.description ? (0, localization_1.getLocalizedText)(item.description, lang) : null,
            descriptions: item.description ? (0, localization_1.parseJsonIfNeeded)(item.description) : null,
            images: Array.isArray(parsedImages) ? parsedImages : [],
        };
    });
    return (0, response_1.SuccessResponse)(res, {
        size_charts: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
async function getSizeChartLists(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const [mpList, attrList, valList] = await Promise.all([
        db.select({ id: schema_1.measurementPoints.id, name: schema_1.measurementPoints.name }).from(schema_1.measurementPoints),
        db.select({ id: schema_1.attributes.id, name: schema_1.attributes.name }).from(schema_1.attributes),
        db
            .select({ id: schema_1.values.id, name: schema_1.values.name, attribute_id: schema_1.values.attribute_id })
            .from(schema_1.values),
    ]);
    const valuesByAttr = new Map();
    for (const v of valList) {
        const arr = valuesByAttr.get(v.attribute_id) ?? [];
        arr.push({ id: v.id, name: (0, localization_1.getLocalizedText)(v.name, lang) });
        valuesByAttr.set(v.attribute_id, arr);
    }
    return (0, response_1.SuccessResponse)(res, {
        measurement_points: mpList.map((mp) => ({
            id: mp.id,
            name: (0, localization_1.getLocalizedText)(mp.name, lang),
        })),
        attributes: attrList.map((attr) => ({
            id: attr.id,
            name: (0, localization_1.getLocalizedText)(attr.name, lang),
            values: valuesByAttr.get(attr.id) ?? [],
        })),
        fit_types: FIT_TYPES,
        stretch_types: STRETCH_TYPES,
    }, 200);
}
async function getSizeChartsSelection(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const list = await db
        .select({ id: schema_1.sizeCharts.id, name: schema_1.sizeCharts.name })
        .from(schema_1.sizeCharts);
    return (0, response_1.SuccessResponse)(res, {
        size_charts: list.map((item) => ({
            id: item.id,
            name: (0, localization_1.getLocalizedText)(item.name, lang),
        })),
    }, 200);
}
async function getSizeChartById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = req.query.lang;
    const matrix = await (0, sizeChartService_1.buildSizeChartMatrix)(db, id, {
        lang,
        rawMultilingual: true,
    });
    if (!matrix)
        throw new Errors_1.NotFound("Size chart not found");
    return (0, response_1.SuccessResponse)(res, { size_chart: matrix }, 200);
}
async function createSizeChart(req, res) {
    const db = req.db;
    const { name, description, images, fit_type, stretch_type, has_inches, has_cm, combinations, } = req.body;
    let imageUrls = [];
    if (Array.isArray(images) && images.length > 0) {
        imageUrls = (await Promise.all(images.map((img) => (0, imageService_1.uploadImage)(req, img, "uploads")))).filter(Boolean);
    }
    const sizeChartId = (0, crypto_1.randomUUID)();
    await db.transaction(async (tx) => {
        await tx.insert(schema_1.sizeCharts).values({
            id: sizeChartId,
            name,
            description: description ?? null,
            images: imageUrls,
            fit_type: fit_type ?? null,
            stretch_type: stretch_type ?? null,
            has_inches: has_inches ?? false,
            has_cm: has_cm ?? true,
        });
        if (Array.isArray(combinations) && combinations.length > 0) {
            await (0, sizeChartService_1.syncSizeChartCombinations)(tx, sizeChartId, combinations);
        }
    });
    return (0, response_1.SuccessResponse)(res, { message: "Size chart created successfully", id: sizeChartId }, 201);
}
async function updateSizeChart(req, res) {
    const db = req.db;
    const { id } = req.params;
    const { name, description, images, fit_type, stretch_type, has_inches, has_cm, combinations, } = req.body;
    const [existing] = await db.select().from(schema_1.sizeCharts).where((0, drizzle_orm_1.eq)(schema_1.sizeCharts.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Size chart not found");
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (description !== undefined)
        updateData.description = description;
    if (fit_type !== undefined)
        updateData.fit_type = fit_type;
    if (stretch_type !== undefined)
        updateData.stretch_type = stretch_type;
    if (has_inches !== undefined)
        updateData.has_inches = has_inches;
    if (has_cm !== undefined)
        updateData.has_cm = has_cm;
    // Delete removed old images from server BEFORE saving the new list
    if (images !== undefined) {
        const parsedOld = (0, localization_1.parseJsonIfNeeded)(existing.images);
        const oldImages = Array.isArray(parsedOld) ? parsedOld : [];
        const newImagesList = Array.isArray(images) ? images : [];
        for (const oldUrl of oldImages) {
            if (!newImagesList.includes(oldUrl)) {
                await (0, imageService_1.deleteImage)(oldUrl);
            }
        }
        updateData.images = (await Promise.all(newImagesList.map((img) => (0, imageService_1.uploadImage)(req, img, "uploads")))).filter(Boolean);
    }
    await db.transaction(async (tx) => {
        if (Object.keys(updateData).length > 0) {
            await tx.update(schema_1.sizeCharts).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.sizeCharts.id, id));
        }
        if (combinations !== undefined && Array.isArray(combinations)) {
            await (0, sizeChartService_1.syncSizeChartCombinations)(tx, id, combinations);
        }
    });
    return (0, response_1.SuccessResponse)(res, { message: "Size chart updated successfully" }, 200);
}
async function deleteSizeChart(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db.select().from(schema_1.sizeCharts).where((0, drizzle_orm_1.eq)(schema_1.sizeCharts.id, id)).limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Size chart not found");
    // Delete all physical images from server BEFORE deleting the DB record
    const parsedOld = (0, localization_1.parseJsonIfNeeded)(existing.images);
    const oldImages = Array.isArray(parsedOld) ? parsedOld : [];
    for (const imgUrl of oldImages) {
        await (0, imageService_1.deleteImage)(imgUrl);
    }
    await db.delete(schema_1.sizeCharts).where((0, drizzle_orm_1.eq)(schema_1.sizeCharts.id, id));
    return (0, response_1.SuccessResponse)(res, { message: "Size chart deleted successfully" }, 200);
}
async function bulkDeleteSizeCharts(req, res) {
    const db = req.db;
    const { ids } = req.body;
    const rows = await db
        .select({ id: schema_1.sizeCharts.id, images: schema_1.sizeCharts.images })
        .from(schema_1.sizeCharts)
        .where((0, drizzle_orm_1.inArray)(schema_1.sizeCharts.id, ids));
    // Delete all physical images from server BEFORE deleting the DB records
    for (const row of rows) {
        const parsedOld = (0, localization_1.parseJsonIfNeeded)(row.images);
        const oldImages = Array.isArray(parsedOld) ? parsedOld : [];
        for (const imgUrl of oldImages) {
            await (0, imageService_1.deleteImage)(imgUrl);
        }
    }
    await db.delete(schema_1.sizeCharts).where((0, drizzle_orm_1.inArray)(schema_1.sizeCharts.id, ids));
    return (0, response_1.SuccessResponse)(res, { message: "Size charts deleted successfully" }, 200);
}
