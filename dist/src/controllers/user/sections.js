"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserSections = getUserSections;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
const pagination_1 = require("../../utils/pagination");
function parseSectionData(rawData) {
    if (!rawData)
        return [];
    if (Array.isArray(rawData))
        return rawData;
    try {
        const parsed = JSON.parse(rawData);
        return Array.isArray(parsed) ? parsed : [];
    }
    catch {
        return [];
    }
}
function parseSectionSettings(rawSettings) {
    if (!rawSettings)
        return null;
    if (typeof rawSettings === "object" && !Array.isArray(rawSettings))
        return rawSettings;
    try {
        const parsed = JSON.parse(rawSettings);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    }
    catch {
        return null;
    }
}
async function getUserSections(req, res) {
    const db = req.db;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const whereClause = (0, drizzle_orm_1.eq)(schema_1.sections.status, true);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.sections)
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select({
        id: schema_1.sections.id,
        name: schema_1.sections.name,
        theme_name: schema_1.sections.theme_name,
        type: schema_1.sections.type,
        order: schema_1.sections.order,
        settings: schema_1.sections.settings,
        data: schema_1.sections.data,
        status: schema_1.sections.status,
    })
        .from(schema_1.sections)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.asc)(schema_1.sections.order), (0, drizzle_orm_1.asc)(schema_1.sections.createdAt))
        .limit(limit)
        .offset(offset);
    const formatted = rows.map((row) => {
        const data = parseSectionData(row.data);
        const firstItem = data[0] && typeof data[0] === "object" ? data[0] : {};
        const settings = parseSectionSettings(row.settings) ??
            (firstItem._settings && typeof firstItem._settings === "object"
                ? firstItem._settings
                : { full_width: false, theme_variant: "default" });
        return {
            id: row.id,
            name: row.name,
            theme_name: row.theme_name,
            type: row.type ?? firstItem._section_type ?? "custom",
            order: row.order ?? firstItem._order ?? 1,
            settings,
            data,
            status: row.status,
        };
    });
    return (0, response_1.SuccessResponse)(res, {
        sections: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
