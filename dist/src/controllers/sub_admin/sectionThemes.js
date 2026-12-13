"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSectionThemesByCentralSection = getSectionThemesByCentralSection;
exports.activateSectionTheme = activateSectionTheme;
exports.deleteSectionTheme = deleteSectionTheme;
exports.updateSectionThemeData = updateSectionThemeData;
const drizzle_orm_1 = require("drizzle-orm");
const crypto_1 = require("crypto");
const tenantDb_1 = require("../../models/tenantDb");
const sections_1 = require("../../models/central/sections");
const sectionThemes_1 = require("../../models/central/sectionThemes");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const pagination_1 = require("../../utils/pagination");
/**
 * 1. Fetch active central `section_themes` by central `section_id` (Paginated)
 * - Compares tenant `sections.name === centralSections.name` AND
 *   tenant `section_themes.name === centralSectionThemes.name`
 * - Adds `status: true` if active for this tenant, else `false`
 */
async function getSectionThemesByCentralSection(req, res) {
    const db = req.db;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const centralSectionId = String(req.query.section_id).trim();
    const [centralSection] = await tenantDb_1.centralDb
        .select({
        id: sections_1.centralSections.id,
        name: sections_1.centralSections.name,
    })
        .from(sections_1.centralSections)
        .where((0, drizzle_orm_1.eq)(sections_1.centralSections.id, centralSectionId))
        .limit(1);
    if (!centralSection) {
        throw new Errors_1.NotFound("Section not found in central schema");
    }
    const whereClause = (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(sectionThemes_1.centralSectionThemes.section_id, centralSectionId), (0, drizzle_orm_1.eq)(sectionThemes_1.centralSectionThemes.status, true));
    const [countResult] = await tenantDb_1.centralDb
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(sectionThemes_1.centralSectionThemes)
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const centralThemesList = await tenantDb_1.centralDb
        .select({
        id: sectionThemes_1.centralSectionThemes.id,
        name: sectionThemes_1.centralSectionThemes.name,
        section_id: sectionThemes_1.centralSectionThemes.section_id,
        createdAt: sectionThemes_1.centralSectionThemes.createdAt,
        updatedAt: sectionThemes_1.centralSectionThemes.updatedAt,
    })
        .from(sectionThemes_1.centralSectionThemes)
        .where(whereClause)
        .orderBy((0, drizzle_orm_1.asc)(sectionThemes_1.centralSectionThemes.createdAt))
        .limit(limit)
        .offset(offset);
    // Check if tenant has a section matching central section name and a selected section_theme
    const [tenantSection] = await db
        .select({ id: schema_1.sections.id, name: schema_1.sections.name })
        .from(schema_1.sections)
        .where((0, drizzle_orm_1.eq)(schema_1.sections.name, centralSection.name))
        .limit(1);
    let tenantSectionThemeName = null;
    let tenantSectionThemeData = null;
    if (tenantSection) {
        const [tenantSectionTheme] = await db
            .select({ name: schema_1.sectionThemes.name, data: schema_1.sectionThemes.data })
            .from(schema_1.sectionThemes)
            .where((0, drizzle_orm_1.eq)(schema_1.sectionThemes.section_id, tenantSection.id))
            .limit(1);
        tenantSectionThemeName = tenantSectionTheme?.name ?? null;
        tenantSectionThemeData = tenantSectionTheme?.data ?? null;
    }
    const formatted = centralThemesList.map((item) => {
        const isActive = Boolean(tenantSection &&
            tenantSection.name === centralSection.name &&
            tenantSectionThemeName !== null &&
            tenantSectionThemeName === item.name);
        return {
            ...item,
            section_name: centralSection.name,
            data: isActive ? (tenantSectionThemeData ?? []) : null,
            status: isActive,
        };
    });
    return (0, response_1.SuccessResponse)(res, {
        section_themes: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
/**
 * 2. Activate a central `section_theme` for the tenant:
 * - Looks up `centralSectionThemes` by `section_theme_id` and its related `centralSections`
 * - Finds the tenant's `sections` row where `sections.name === centralSections.name`
 * - If tenant `section_themes` already has a row for that `section_id`, updates `name`;
 *   otherwise inserts a new `section_themes` row
 */
async function activateSectionTheme(req, res) {
    const db = req.db;
    const { section_theme_id } = req.body;
    const [centralRow] = await tenantDb_1.centralDb
        .select({
        id: sectionThemes_1.centralSectionThemes.id,
        name: sectionThemes_1.centralSectionThemes.name,
        section_id: sectionThemes_1.centralSectionThemes.section_id,
        section_name: sections_1.centralSections.name,
    })
        .from(sectionThemes_1.centralSectionThemes)
        .innerJoin(sections_1.centralSections, (0, drizzle_orm_1.eq)(sectionThemes_1.centralSectionThemes.section_id, sections_1.centralSections.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(sectionThemes_1.centralSectionThemes.id, section_theme_id), (0, drizzle_orm_1.eq)(sectionThemes_1.centralSectionThemes.status, true)))
        .limit(1);
    if (!centralRow) {
        throw new Errors_1.NotFound("Section theme not found in central schema");
    }
    const [tenantSection] = await db
        .select({ id: schema_1.sections.id, name: schema_1.sections.name })
        .from(schema_1.sections)
        .where((0, drizzle_orm_1.eq)(schema_1.sections.name, centralRow.section_name))
        .limit(1);
    if (!tenantSection) {
        throw new Errors_1.NotFound(`Section "${centralRow.section_name}" not found in tenant sections`);
    }
    const [existing] = await db
        .select()
        .from(schema_1.sectionThemes)
        .where((0, drizzle_orm_1.eq)(schema_1.sectionThemes.section_id, tenantSection.id))
        .limit(1);
    if (existing) {
        await db
            .update(schema_1.sectionThemes)
            .set({ name: centralRow.name })
            .where((0, drizzle_orm_1.eq)(schema_1.sectionThemes.id, existing.id));
        const [updated] = await db
            .select()
            .from(schema_1.sectionThemes)
            .where((0, drizzle_orm_1.eq)(schema_1.sectionThemes.id, existing.id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Section theme updated successfully",
            section_theme: updated,
        }, 200);
    }
    const newId = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.sectionThemes).values({
        id: newId,
        name: centralRow.name,
        section_id: tenantSection.id,
    });
    const [created] = await db
        .select()
        .from(schema_1.sectionThemes)
        .where((0, drizzle_orm_1.eq)(schema_1.sectionThemes.id, newId))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Section theme activated successfully",
        section_theme: created,
    }, 201);
}
/**
 * 3. Delete a tenant `section_themes` record by ID
 */
async function deleteSectionTheme(req, res) {
    const db = req.db;
    const { id } = req.params;
    const [existing] = await db
        .select({ id: schema_1.sectionThemes.id })
        .from(schema_1.sectionThemes)
        .where((0, drizzle_orm_1.eq)(schema_1.sectionThemes.id, id))
        .limit(1);
    if (!existing) {
        throw new Errors_1.NotFound("Section theme not found");
    }
    await db.delete(schema_1.sectionThemes).where((0, drizzle_orm_1.eq)(schema_1.sectionThemes.id, id));
    return (0, response_1.SuccessResponse)(res, {
        message: "Section theme deleted successfully",
    }, 200);
}
/**
 * 4. Update `data` JSON array on tenant `section_themes` by `section_name` and `section_theme_name`
 */
async function updateSectionThemeData(req, res) {
    const db = req.db;
    const { section_name, section_theme_name, data } = req.body;
    const trimmedSectionName = section_name.trim();
    const trimmedThemeName = section_theme_name.trim();
    const [tenantSection] = await db
        .select({ id: schema_1.sections.id })
        .from(schema_1.sections)
        .where((0, drizzle_orm_1.eq)(schema_1.sections.name, trimmedSectionName))
        .limit(1);
    if (!tenantSection) {
        throw new Errors_1.NotFound(`Section "${trimmedSectionName}" not found`);
    }
    const [tenantSectionTheme] = await db
        .select()
        .from(schema_1.sectionThemes)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.sectionThemes.section_id, tenantSection.id), (0, drizzle_orm_1.eq)(schema_1.sectionThemes.name, trimmedThemeName)))
        .limit(1);
    if (!tenantSectionTheme) {
        throw new Errors_1.NotFound(`Section theme "${trimmedThemeName}" not found for section "${trimmedSectionName}"`);
    }
    await db
        .update(schema_1.sectionThemes)
        .set({ data })
        .where((0, drizzle_orm_1.eq)(schema_1.sectionThemes.id, tenantSectionTheme.id));
    const [updated] = await db
        .select()
        .from(schema_1.sectionThemes)
        .where((0, drizzle_orm_1.eq)(schema_1.sectionThemes.id, tenantSectionTheme.id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Section theme data updated successfully",
        section_theme: updated,
    }, 200);
}
