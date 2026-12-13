"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getFacebookPixel = getFacebookPixel;
exports.upsertFacebookPixel = upsertFacebookPixel;
exports.getTiktokPixel = getTiktokPixel;
exports.upsertTiktokPixel = upsertTiktokPixel;
exports.getGoogleAnalytics = getGoogleAnalytics;
exports.upsertGoogleAnalytics = upsertGoogleAnalytics;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
async function getFacebookPixel(req, res) {
    const db = req.db;
    const [pixel] = await db.select().from(schema_1.facebookPixels).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        facebook_pixel: pixel || null,
    }, 200);
}
async function upsertFacebookPixel(req, res) {
    const db = req.db;
    const { pixel_id, status } = req.body;
    const [existing] = await db.select().from(schema_1.facebookPixels).limit(1);
    if (existing) {
        await db
            .update(schema_1.facebookPixels)
            .set({
            pixel_id: pixel_id.trim(),
            ...(status !== undefined ? { status } : {}),
        })
            .where((0, drizzle_orm_1.eq)(schema_1.facebookPixels.id, existing.id));
        const [updated] = await db
            .select()
            .from(schema_1.facebookPixels)
            .where((0, drizzle_orm_1.eq)(schema_1.facebookPixels.id, existing.id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Facebook pixel updated successfully",
            facebook_pixel: updated,
        }, 200);
    }
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.facebookPixels).values({
        id,
        pixel_id: pixel_id.trim(),
        status: status ?? true,
    });
    const [created] = await db
        .select()
        .from(schema_1.facebookPixels)
        .where((0, drizzle_orm_1.eq)(schema_1.facebookPixels.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Facebook pixel created successfully",
        facebook_pixel: created,
    }, 201);
}
async function getTiktokPixel(req, res) {
    const db = req.db;
    const [pixel] = await db.select().from(schema_1.tiktokPixels).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        tiktok_pixel: pixel || null,
    }, 200);
}
async function upsertTiktokPixel(req, res) {
    const db = req.db;
    const { pixel_id, access_token, status } = req.body;
    const [existing] = await db.select().from(schema_1.tiktokPixels).limit(1);
    if (existing) {
        await db
            .update(schema_1.tiktokPixels)
            .set({
            pixel_id: pixel_id.trim(),
            ...(access_token !== undefined
                ? { access_token: access_token ? access_token.trim() : null }
                : {}),
            ...(status !== undefined ? { status } : {}),
        })
            .where((0, drizzle_orm_1.eq)(schema_1.tiktokPixels.id, existing.id));
        const [updated] = await db
            .select()
            .from(schema_1.tiktokPixels)
            .where((0, drizzle_orm_1.eq)(schema_1.tiktokPixels.id, existing.id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "TikTok pixel updated successfully",
            tiktok_pixel: updated,
        }, 200);
    }
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.tiktokPixels).values({
        id,
        pixel_id: pixel_id.trim(),
        access_token: access_token ? access_token.trim() : null,
        status: status ?? true,
    });
    const [created] = await db
        .select()
        .from(schema_1.tiktokPixels)
        .where((0, drizzle_orm_1.eq)(schema_1.tiktokPixels.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "TikTok pixel created successfully",
        tiktok_pixel: created,
    }, 201);
}
async function getGoogleAnalytics(req, res) {
    const db = req.db;
    const [analytics] = await db.select().from(schema_1.googleAnalytics).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        google_analytics: analytics || null,
    }, 200);
}
async function upsertGoogleAnalytics(req, res) {
    const db = req.db;
    const { tracking_id, analytics_property_id, status } = req.body;
    const [existing] = await db.select().from(schema_1.googleAnalytics).limit(1);
    if (existing) {
        await db
            .update(schema_1.googleAnalytics)
            .set({
            tracking_id: tracking_id.trim(),
            analytics_property_id: analytics_property_id.trim(),
            ...(status !== undefined ? { status } : {}),
        })
            .where((0, drizzle_orm_1.eq)(schema_1.googleAnalytics.id, existing.id));
        const [updated] = await db
            .select()
            .from(schema_1.googleAnalytics)
            .where((0, drizzle_orm_1.eq)(schema_1.googleAnalytics.id, existing.id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Google Analytics settings updated successfully",
            google_analytics: updated,
        }, 200);
    }
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.googleAnalytics).values({
        id,
        tracking_id: tracking_id.trim(),
        analytics_property_id: analytics_property_id.trim(),
        status: status ?? false,
    });
    const [created] = await db
        .select()
        .from(schema_1.googleAnalytics)
        .where((0, drizzle_orm_1.eq)(schema_1.googleAnalytics.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Google Analytics settings created successfully",
        google_analytics: created,
    }, 201);
}
