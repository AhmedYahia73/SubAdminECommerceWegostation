"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllSections = getAllSections;
exports.getSectionByIdentifier = getSectionByIdentifier;
exports.upsertSection = upsertSection;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const pagination_1 = require("../../utils/pagination");
const upload_1 = require("../../middlewares/upload");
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
function normalizeInputArray(input) {
    if (Array.isArray(input))
        return input;
    if (typeof input === "string") {
        try {
            const parsed = JSON.parse(input);
            return Array.isArray(parsed) ? parsed : [];
        }
        catch {
            return [];
        }
    }
    return [];
}
function normalizeInputSettings(input) {
    if (!input)
        return undefined;
    if (typeof input === "object" && !Array.isArray(input))
        return input;
    if (typeof input === "string") {
        try {
            const parsed = JSON.parse(input);
            return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : undefined;
        }
        catch {
            return undefined;
        }
    }
    return undefined;
}
/**
 * Replaces `__file_<index>__` placeholders in section items with uploaded URLs from `image_<index>`.
 */
function resolveSectionDataFiles(req, items) {
    const files = Array.isArray(req.files) ? req.files : [];
    const fileUrlMap = new Map();
    for (const file of files) {
        fileUrlMap.set(file.fieldname, (0, upload_1.getFileUrl)(req, file));
    }
    return items.map((item) => {
        if (!item || typeof item !== "object")
            return item;
        const updatedItem = { ...item };
        for (const [key, val] of Object.entries(updatedItem)) {
            if (typeof val === "string") {
                const match = val.trim().match(/^__file_(\d+)__$/);
                if (match) {
                    const fieldName = `image_${match[1]}`;
                    const uploadedUrl = fileUrlMap.get(fieldName);
                    if (uploadedUrl) {
                        updatedItem[key] = uploadedUrl;
                    }
                }
            }
        }
        return updatedItem;
    });
}
function formatSection(row) {
    const data = parseSectionData(row.data);
    const firstItem = data[0] && typeof data[0] === "object" ? data[0] : {};
    const settings = parseSectionSettings(row.settings) ??
        (firstItem._settings && typeof firstItem._settings === "object"
            ? firstItem._settings
            : { full_width: false, theme_variant: "default" });
    return {
        id: row.id,
        name: row.name,
        type: row.type ?? firstItem._section_type ?? "custom",
        order: row.order ?? firstItem._order ?? 1,
        settings,
        data,
        status: row.status,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}
// 1. Fetch All Sections (Paginated, with optional ?name= or ?status= or ?type= filters)
async function getAllSections(req, res) {
    const db = req.db;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const nameFilter = typeof req.query.name === "string" ? req.query.name.trim() : undefined;
    const typeFilter = typeof req.query.type === "string" ? req.query.type.trim() : undefined;
    const statusFilter = typeof req.query.status === "string"
        ? req.query.status === "true" || req.query.status === "1"
        : undefined;
    const conditions = [];
    if (nameFilter) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.sections.name, nameFilter));
    }
    if (typeFilter) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.sections.type, typeFilter));
    }
    if (statusFilter !== undefined) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.sections.status, statusFilter));
    }
    const whereClause = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.sections)
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select()
        .from(schema_1.sections)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.asc)(schema_1.sections.order), (0, drizzle_orm_1.asc)(schema_1.sections.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, {
        sections: rows.map(formatSection),
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 2. Fetch Single Section by ID or Name
async function getSectionByIdentifier(req, res) {
    const db = req.db;
    const { identifier } = req.params;
    const [row] = await db
        .select()
        .from(schema_1.sections)
        .where((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.sections.id, identifier), (0, drizzle_orm_1.eq)(schema_1.sections.name, identifier)))
        .limit(1);
    if (!row) {
        throw new Errors_1.NotFound("Section not found");
    }
    return (0, response_1.SuccessResponse)(res, { section: formatSection(row) }, 200);
}
// 3. Create or Update Section by Name (Upsert)
async function upsertSection(req, res) {
    const db = req.db;
    const { name, type, order, settings, data, status } = req.body;
    const rawDataArray = data !== undefined ? resolveSectionDataFiles(req, normalizeInputArray(data)) : undefined;
    const firstItem = rawDataArray?.[0] && typeof rawDataArray[0] === "object" ? rawDataArray[0] : {};
    const resolvedType = type !== undefined
        ? String(type).trim() || null
        : firstItem._section_type
            ? String(firstItem._section_type).trim()
            : undefined;
    const trimmedName = name
        ? String(name).trim()
        : resolvedType
            ? resolvedType
            : "";
    if (!trimmedName) {
        throw new Errors_1.BadRequest("Section name or type is required");
    }
    const resolvedOrder = order !== undefined
        ? Number(order)
        : firstItem._order !== undefined
            ? Number(firstItem._order)
            : undefined;
    const resolvedSettings = normalizeInputSettings(settings) ?? normalizeInputSettings(firstItem._settings);
    const [existing] = await db
        .select()
        .from(schema_1.sections)
        .where((0, drizzle_orm_1.eq)(schema_1.sections.name, trimmedName))
        .limit(1);
    if (existing) {
        const updateData = {};
        if (resolvedType !== undefined) {
            updateData.type = resolvedType;
        }
        if (resolvedOrder !== undefined && !Number.isNaN(resolvedOrder)) {
            updateData.order = resolvedOrder;
        }
        if (resolvedSettings !== undefined) {
            updateData.settings = JSON.stringify(resolvedSettings);
        }
        if (rawDataArray !== undefined) {
            updateData.data = JSON.stringify(rawDataArray);
        }
        if (status !== undefined) {
            updateData.status =
                typeof status === "string" ? status === "true" || status === "1" : Boolean(status);
        }
        if (Object.keys(updateData).length > 0) {
            await db.update(schema_1.sections).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.sections.id, existing.id));
        }
        const [updated] = await db
            .select()
            .from(schema_1.sections)
            .where((0, drizzle_orm_1.eq)(schema_1.sections.id, existing.id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Section updated successfully",
            section: formatSection(updated),
        }, 200);
    }
    const parsedStatus = status !== undefined
        ? typeof status === "string"
            ? status === "true" || status === "1"
            : Boolean(status)
        : true;
    await db.insert(schema_1.sections).values({
        name: trimmedName,
        type: resolvedType ?? null,
        order: resolvedOrder !== undefined && !Number.isNaN(resolvedOrder) ? resolvedOrder : 1,
        settings: resolvedSettings ? JSON.stringify(resolvedSettings) : null,
        data: JSON.stringify(rawDataArray ?? []),
        status: parsedStatus,
    });
    const [created] = await db
        .select()
        .from(schema_1.sections)
        .where((0, drizzle_orm_1.eq)(schema_1.sections.name, trimmedName))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Section created successfully",
        section: formatSection(created),
    }, 201);
}
