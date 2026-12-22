"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserBrands = getUserBrands;
exports.getUserFeaturedBrands = getUserFeaturedBrands;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
const pagination_1 = require("../../utils/pagination");
const search_1 = require("../../utils/search");
async function fetchUserBrands(req, res, featuredOnly) {
    const db = req.db;
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const search = (0, search_1.extractSearchTerm)(req);
    const conditions = [];
    if (featuredOnly)
        conditions.push((0, drizzle_orm_1.eq)(schema_1.brands.featured, true));
    const searchCondition = (0, search_1.buildTextSearchCondition)([schema_1.brands.name], search);
    if (searchCondition)
        conditions.push(searchCondition);
    const whereClause = conditions.length > 0 ? (0, drizzle_orm_1.and)(...conditions) : undefined;
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.brands)
        .where(whereClause);
    const total = Number(countResult?.total || 0);
    const list = await db
        .select({
        id: schema_1.brands.id,
        name: schema_1.brands.name,
        logo: schema_1.brands.logo,
    })
        .from(schema_1.brands)
        .where(whereClause)
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, {
        brands: list,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
async function getUserBrands(req, res) {
    return fetchUserBrands(req, res, false);
}
async function getUserFeaturedBrands(req, res) {
    return fetchUserBrands(req, res, true);
}
