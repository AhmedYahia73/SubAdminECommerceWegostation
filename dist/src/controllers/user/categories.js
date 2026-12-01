"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserCategories = getUserCategories;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pagination_1 = require("../../utils/pagination");
async function getUserCategories(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const [countResult] = await db.select({ total: (0, drizzle_orm_1.sql) `count(*)` }).from(schema_1.categories);
    const total = Number(countResult?.total || 0);
    const list = await db
        .select({
        id: schema_1.categories.id,
        name: schema_1.categories.name,
        category_id: schema_1.categories.category_id,
        order_number: schema_1.categories.order_number,
        banner: schema_1.categories.banner,
        icon: schema_1.categories.icon,
        cover_image: schema_1.categories.cover_image,
    })
        .from(schema_1.categories)
        .orderBy((0, drizzle_orm_1.asc)(schema_1.categories.order_number))
        .limit(limit)
        .offset(offset);
    const formatted = list.map((item) => ({
        id: item.id,
        name: (0, localization_1.getLocalizedText)(item.name, lang),
        category_id: item.category_id,
        order_number: item.order_number,
        banner: item.banner,
        icon: item.icon,
        cover_image: item.cover_image,
    }));
    return (0, response_1.SuccessResponse)(res, {
        categories: formatted,
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
