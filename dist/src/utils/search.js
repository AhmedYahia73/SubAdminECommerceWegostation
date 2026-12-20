"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractSearchTerm = extractSearchTerm;
exports.buildJsonSearchCondition = buildJsonSearchCondition;
exports.buildTextSearchCondition = buildTextSearchCondition;
const drizzle_orm_1 = require("drizzle-orm");
/**
 * Extracts and trims the optional `search` query parameter.
 */
function extractSearchTerm(req) {
    return typeof req.query.search === "string" ? req.query.search.trim() : "";
}
/**
 * Builds a case-insensitive LIKE condition across one or more JSON columns
 * (supports both multilingual objects like {"ar":"...","en":"..."} and JSON arrays).
 */
function buildJsonSearchCondition(columns, search) {
    if (!search || columns.length === 0)
        return undefined;
    const pattern = `%${search.toLowerCase()}%`;
    const conditions = columns.map((col) => (0, drizzle_orm_1.sql) `LOWER(COALESCE(CAST(JSON_EXTRACT(${col}, '$.*') AS CHAR), CAST(${col} AS CHAR))) LIKE ${pattern}`);
    return conditions.length === 1 ? conditions[0] : (0, drizzle_orm_1.or)(...conditions);
}
/**
 * Builds a case-insensitive LIKE condition across one or more plain text columns.
 */
function buildTextSearchCondition(columns, search) {
    if (!search || columns.length === 0)
        return undefined;
    const pattern = `%${search.toLowerCase()}%`;
    const conditions = columns.map((col) => (0, drizzle_orm_1.sql) `LOWER(COALESCE(${col}, '')) LIKE ${pattern}`);
    return conditions.length === 1 ? conditions[0] : (0, drizzle_orm_1.or)(...conditions);
}
