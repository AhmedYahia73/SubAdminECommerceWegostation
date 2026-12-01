"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBoosta = getBoosta;
exports.createOrUpdateBoosta = createOrUpdateBoosta;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
// 1. View Boosta Configuration (Fetches first record)
async function getBoosta(req, res) {
    const db = req.db;
    const rows = await db.select().from(schema_1.boosta).limit(1);
    return (0, response_1.SuccessResponse)(res, { boosta: rows[0] || null }, 200);
}
// 2. Create or Update Boosta Configuration (Update if exists, Create if not)
async function createOrUpdateBoosta(req, res) {
    const db = req.db;
    const { api_key, business_location_id, webhook_secret, environment, status } = req.body;
    const existing = await db.select().from(schema_1.boosta).limit(1);
    if (existing[0]) {
        const updateData = {};
        if (api_key !== undefined)
            updateData.api_key = api_key.trim();
        if (business_location_id !== undefined) {
            updateData.business_location_id = business_location_id ? business_location_id.trim() : null;
        }
        if (webhook_secret !== undefined) {
            updateData.webhook_secret = webhook_secret ? webhook_secret.trim() : null;
        }
        if (environment !== undefined)
            updateData.environment = environment;
        if (status !== undefined)
            updateData.status = Boolean(status);
        if (Object.keys(updateData).length > 0) {
            await db.update(schema_1.boosta).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.boosta.id, existing[0].id));
        }
        const [updated] = await db
            .select()
            .from(schema_1.boosta)
            .where((0, drizzle_orm_1.eq)(schema_1.boosta.id, existing[0].id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Boosta settings updated successfully",
            boosta: updated,
        }, 200);
    }
    await db.insert(schema_1.boosta).values({
        api_key: api_key.trim(),
        business_location_id: business_location_id ? business_location_id.trim() : null,
        webhook_secret: webhook_secret ? webhook_secret.trim() : null,
        environment: environment || "Live",
        status: status !== undefined ? Boolean(status) : true,
    });
    const [created] = await db.select().from(schema_1.boosta).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Boosta settings created successfully",
        boosta: created,
    }, 201);
}
