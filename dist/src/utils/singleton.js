"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeNullableString = normalizeNullableString;
exports.fetchSingleton = fetchSingleton;
exports.upsertSingleton = upsertSingleton;
const drizzle_orm_1 = require("drizzle-orm");
const response_1 = require("./response");
function normalizeNullableString(value) {
    if (value === null || value === undefined)
        return null;
    const trimmed = String(value).trim();
    return trimmed.length > 0 ? trimmed : null;
}
/**
 * Fetch the single row of a singleton tenant table.
 */
async function fetchSingleton(req, res, table, responseKey) {
    const rows = await req.db.select().from(table).limit(1);
    return (0, response_1.SuccessResponse)(res, { [responseKey]: rows[0] ?? null }, 200);
}
/**
 * Update the single row if it exists, or create it if the table is empty.
 */
async function upsertSingleton(req, res, table, fields, responseKey, label) {
    const db = req.db;
    const existing = await db.select().from(table).limit(1);
    if (existing[0]) {
        const updateData = {};
        for (const [key, val] of Object.entries(fields)) {
            if (val !== undefined) {
                updateData[key] = normalizeNullableString(val);
            }
        }
        if (Object.keys(updateData).length > 0) {
            await db.update(table).set(updateData).where((0, drizzle_orm_1.eq)(table.id, existing[0].id));
        }
        const [updated] = await db
            .select()
            .from(table)
            .where((0, drizzle_orm_1.eq)(table.id, existing[0].id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: `${label} updated successfully`,
            [responseKey]: updated,
        }, 200);
    }
    const insertData = {};
    for (const [key, val] of Object.entries(fields)) {
        insertData[key] = normalizeNullableString(val);
    }
    await db.insert(table).values(insertData);
    const [created] = await db.select().from(table).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: `${label} created successfully`,
        [responseKey]: created,
    }, 201);
}
