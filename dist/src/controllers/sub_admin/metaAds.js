"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMetaAds = getMetaAds;
exports.upsertMetaAds = upsertMetaAds;
exports.getMetaAdsInsights = getMetaAdsInsights;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
const metaAdsService_1 = require("../../services/metaAdsService");
// 1. Fetch Meta Ads Configuration
async function getMetaAds(req, res) {
    const db = req.db;
    const [config] = await db.select().from(schema_1.metaAds).limit(1);
    return (0, response_1.SuccessResponse)(res, { meta_ads: config || null }, 200);
}
// 2. Upsert Meta Ads Configuration (Create if not exists, Update if exists)
async function upsertMetaAds(req, res) {
    const db = req.db;
    const { ad_account_id, access_token, app_id, app_secret, pixel_id, api_version, status, } = req.body;
    const normalizedAccountId = (0, metaAdsService_1.normalizeAdAccountId)(ad_account_id);
    const normalizedVersion = api_version
        ? api_version.trim().startsWith("v")
            ? api_version.trim()
            : `v${api_version.trim()}`
        : undefined;
    const [existing] = await db.select().from(schema_1.metaAds).limit(1);
    if (existing) {
        const updateData = {
            ad_account_id: normalizedAccountId,
            access_token: access_token.trim(),
        };
        if (app_id !== undefined) {
            updateData.app_id = app_id ? app_id.trim() : null;
        }
        if (app_secret !== undefined) {
            updateData.app_secret = app_secret ? app_secret.trim() : null;
        }
        if (pixel_id !== undefined) {
            updateData.pixel_id = pixel_id ? pixel_id.trim() : null;
        }
        if (normalizedVersion !== undefined) {
            updateData.api_version = normalizedVersion;
        }
        if (status !== undefined) {
            updateData.status = Boolean(status);
        }
        await db.update(schema_1.metaAds).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.metaAds.id, existing.id));
        const [updated] = await db
            .select()
            .from(schema_1.metaAds)
            .where((0, drizzle_orm_1.eq)(schema_1.metaAds.id, existing.id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Meta Ads settings updated successfully",
            meta_ads: updated,
        }, 200);
    }
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.metaAds).values({
        id,
        ad_account_id: normalizedAccountId,
        access_token: access_token.trim(),
        app_id: app_id ? app_id.trim() : null,
        app_secret: app_secret ? app_secret.trim() : null,
        pixel_id: pixel_id ? pixel_id.trim() : null,
        api_version: normalizedVersion || "v21.0",
        status: status !== undefined ? Boolean(status) : true,
    });
    const [created] = await db
        .select()
        .from(schema_1.metaAds)
        .where((0, drizzle_orm_1.eq)(schema_1.metaAds.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Meta Ads settings created successfully",
        meta_ads: created,
    }, 201);
}
// 3. Fetch Live Meta Ads Insights (Conversion Rate, ROAS, CPA, Spend, Funnel, etc.)
async function getMetaAdsInsights(req, res) {
    const db = req.db;
    const { date_preset, since, until, level, time_increment, conversion_action, } = req.query;
    const insights = await (0, metaAdsService_1.fetchMetaAdsInsights)(db, {
        date_preset,
        since,
        until,
        level,
        time_increment,
        conversion_action,
    });
    return (0, response_1.SuccessResponse)(res, insights, 200);
}
