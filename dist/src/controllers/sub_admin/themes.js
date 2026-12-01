"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCentralThemes = getCentralThemes;
exports.getTheme = getTheme;
exports.upsertTheme = upsertTheme;
const drizzle_orm_1 = require("drizzle-orm");
const tenantDb_1 = require("../../models/tenantDb");
const themes_1 = require("../../models/central/themes");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
// 1. Fetch active themes from Central Schema
async function getCentralThemes(_req, res) {
    const list = await tenantDb_1.centralDb
        .select({
        id: themes_1.centralThemes.id,
        name: themes_1.centralThemes.name,
        status: themes_1.centralThemes.status,
        createdAt: themes_1.centralThemes.createdAt,
        updatedAt: themes_1.centralThemes.updatedAt,
    })
        .from(themes_1.centralThemes)
        .where((0, drizzle_orm_1.eq)(themes_1.centralThemes.status, true));
    return (0, response_1.SuccessResponse)(res, { themes: list }, 200);
}
// 2. Fetch tenant's selected theme
async function getTheme(req, res) {
    const db = req.db;
    const rows = await db.select().from(schema_1.theme).limit(1);
    return (0, response_1.SuccessResponse)(res, { theme: rows[0] || null }, 200);
}
// 3. Select / Update tenant's theme (must exist & be active in central themes)
async function upsertTheme(req, res) {
    const db = req.db;
    const trimmedName = String(req.body.name).trim();
    // Validate that the theme name exists and is active in central schema
    const [centralTheme] = await tenantDb_1.centralDb
        .select({
        id: themes_1.centralThemes.id,
        name: themes_1.centralThemes.name,
    })
        .from(themes_1.centralThemes)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(themes_1.centralThemes.name, trimmedName), (0, drizzle_orm_1.eq)(themes_1.centralThemes.status, true)))
        .limit(1);
    if (!centralTheme) {
        throw new Errors_1.NotFound("Theme not found in central themes");
    }
    const existing = await db.select().from(schema_1.theme).limit(1);
    if (existing[0]) {
        await db
            .update(schema_1.theme)
            .set({ name: centralTheme.name })
            .where((0, drizzle_orm_1.eq)(schema_1.theme.id, existing[0].id));
        const [updated] = await db
            .select()
            .from(schema_1.theme)
            .where((0, drizzle_orm_1.eq)(schema_1.theme.id, existing[0].id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Theme updated successfully",
            theme: updated,
        }, 200);
    }
    await db.insert(schema_1.theme).values({
        name: centralTheme.name,
    });
    const [created] = await db.select().from(schema_1.theme).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Theme created successfully",
        theme: created,
    }, 201);
}
