"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllCustomLabels = getAllCustomLabels;
exports.getCustomLabelsSelection = getCustomLabelsSelection;
exports.getCustomLabelById = getCustomLabelById;
exports.createCustomLabel = createCustomLabel;
exports.updateCustomLabel = updateCustomLabel;
exports.deleteCustomLabel = deleteCustomLabel;
exports.bulkDeleteCustomLabels = bulkDeleteCustomLabels;
const schema_1 = require("../../models/schema");
const drizzle_orm_1 = require("drizzle-orm");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pagination_1 = require("../../utils/pagination");
const search_1 = require("../../utils/search");
async function getAllCustomLabels(req, res) {
    const db = req.db;
    const lang = req.query.lang;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const search = (0, search_1.extractSearchTerm)(req);
    const whereCondition = (0, search_1.buildJsonSearchCondition)([schema_1.customLabels.name], search);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.customLabels)
        .where(whereCondition);
    const total = Number(countResult?.total || 0);
    const list = await db
        .select()
        .from(schema_1.customLabels)
        .where(whereCondition)
        .limit(limit)
        .offset(offset);
    const formatted = list.map((item) => ({
        ...item,
        name: (0, localization_1.getLocalizedText)(item.name, lang),
        names: (0, localization_1.parseJsonIfNeeded)(item.name),
    }));
    return (0, response_1.SuccessResponse)(res, {
        custom_labels: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
async function getCustomLabelsSelection(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const list = await db
        .select({
        id: schema_1.customLabels.id,
        name: schema_1.customLabels.name,
    })
        .from(schema_1.customLabels)
        .where((0, drizzle_orm_1.eq)(schema_1.customLabels.status, true));
    const formatted = list.map((item) => ({
        id: item.id,
        name: (0, localization_1.getLocalizedText)(item.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { custom_labels: formatted }, 200);
}
async function getCustomLabelById(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = req.query.lang;
    const row = await db.select().from(schema_1.customLabels).where((0, drizzle_orm_1.eq)(schema_1.customLabels.id, id)).limit(1);
    if (!row[0])
        throw new Errors_1.NotFound("Custom label not found");
    const custom_label = {
        ...row[0],
        name: (0, localization_1.parseJsonIfNeeded)(row[0].name),
        localized_name: (0, localization_1.getLocalizedText)(row[0].name, lang),
    };
    return (0, response_1.SuccessResponse)(res, { custom_label }, 200);
}
async function createCustomLabel(req, res) {
    const db = req.db;
    const { name, status } = req.body;
    await db.insert(schema_1.customLabels).values({
        name,
        status: status !== undefined ? status : true,
    });
    return (0, response_1.SuccessResponse)(res, { message: "Custom label created successfully" }, 201);
}
async function updateCustomLabel(req, res) {
    const db = req.db;
    const { id } = req.params;
    const { name, status } = req.body;
    const existing = await db.select().from(schema_1.customLabels).where((0, drizzle_orm_1.eq)(schema_1.customLabels.id, id)).limit(1);
    if (!existing[0])
        throw new Errors_1.NotFound("Custom label not found");
    const updateData = {};
    if (name !== undefined)
        updateData.name = name;
    if (status !== undefined)
        updateData.status = status;
    if (Object.keys(updateData).length > 0) {
        await db.update(schema_1.customLabels).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.customLabels.id, id));
    }
    return (0, response_1.SuccessResponse)(res, { message: "Custom label updated successfully" }, 200);
}
async function deleteCustomLabel(req, res) {
    const db = req.db;
    const { id } = req.params;
    const existing = await db.select().from(schema_1.customLabels).where((0, drizzle_orm_1.eq)(schema_1.customLabels.id, id)).limit(1);
    if (!existing[0])
        throw new Errors_1.NotFound("Custom label not found");
    await db.delete(schema_1.customLabels).where((0, drizzle_orm_1.eq)(schema_1.customLabels.id, id));
    return (0, response_1.SuccessResponse)(res, { message: "Custom label deleted successfully" }, 200);
}
async function bulkDeleteCustomLabels(req, res) {
    const db = req.db;
    const { ids } = req.body;
    const existing = await db
        .select({ id: schema_1.customLabels.id })
        .from(schema_1.customLabels)
        .where((0, drizzle_orm_1.inArray)(schema_1.customLabels.id, ids));
    if (existing.length === 0)
        throw new Errors_1.NotFound("No custom labels found for the provided IDs");
    await db.delete(schema_1.customLabels).where((0, drizzle_orm_1.inArray)(schema_1.customLabels.id, ids));
    return (0, response_1.SuccessResponse)(res, { message: "Custom labels deleted successfully", deletedCount: existing.length }, 200);
}
