"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getGoogleAuthSettings = getGoogleAuthSettings;
exports.upsertGoogleAuthSettings = upsertGoogleAuthSettings;
exports.getAppleAuthSettings = getAppleAuthSettings;
exports.upsertAppleAuthSettings = upsertAppleAuthSettings;
const crypto_1 = require("crypto");
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
async function getGoogleAuthSettings(req, res) {
    const db = req.db;
    const [settings] = await db.select().from(schema_1.googleAuthSettings).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        google_auth: settings || null,
    }, 200);
}
async function upsertGoogleAuthSettings(req, res) {
    const db = req.db;
    const { client_id, client_secret, status } = req.body;
    const [existing] = await db.select().from(schema_1.googleAuthSettings).limit(1);
    if (existing) {
        await db
            .update(schema_1.googleAuthSettings)
            .set({
            client_id: client_id.trim(),
            client_secret: client_secret.trim(),
            ...(status !== undefined ? { status } : {}),
        })
            .where((0, drizzle_orm_1.eq)(schema_1.googleAuthSettings.id, existing.id));
        const [updated] = await db
            .select()
            .from(schema_1.googleAuthSettings)
            .where((0, drizzle_orm_1.eq)(schema_1.googleAuthSettings.id, existing.id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Google auth settings updated successfully",
            google_auth: updated,
        }, 200);
    }
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.googleAuthSettings).values({
        id,
        client_id: client_id.trim(),
        client_secret: client_secret.trim(),
        status: status ?? false,
    });
    const [created] = await db
        .select()
        .from(schema_1.googleAuthSettings)
        .where((0, drizzle_orm_1.eq)(schema_1.googleAuthSettings.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Google auth settings created successfully",
        google_auth: created,
    }, 201);
}
async function getAppleAuthSettings(req, res) {
    const db = req.db;
    const [settings] = await db.select().from(schema_1.appleAuthSettings).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        apple_auth: settings || null,
    }, 200);
}
async function upsertAppleAuthSettings(req, res) {
    const db = req.db;
    const { client_id, team_id, key_id, private_key, status } = req.body;
    const [existing] = await db.select().from(schema_1.appleAuthSettings).limit(1);
    if (existing) {
        await db
            .update(schema_1.appleAuthSettings)
            .set({
            client_id: client_id.trim(),
            team_id: team_id.trim(),
            key_id: key_id.trim(),
            private_key: private_key.trim(),
            ...(status !== undefined ? { status } : {}),
        })
            .where((0, drizzle_orm_1.eq)(schema_1.appleAuthSettings.id, existing.id));
        const [updated] = await db
            .select()
            .from(schema_1.appleAuthSettings)
            .where((0, drizzle_orm_1.eq)(schema_1.appleAuthSettings.id, existing.id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Apple auth settings updated successfully",
            apple_auth: updated,
        }, 200);
    }
    const id = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.appleAuthSettings).values({
        id,
        client_id: client_id.trim(),
        team_id: team_id.trim(),
        key_id: key_id.trim(),
        private_key: private_key.trim(),
        status: status ?? false,
    });
    const [created] = await db
        .select()
        .from(schema_1.appleAuthSettings)
        .where((0, drizzle_orm_1.eq)(schema_1.appleAuthSettings.id, id))
        .limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Apple auth settings created successfully",
        apple_auth: created,
    }, 201);
}
