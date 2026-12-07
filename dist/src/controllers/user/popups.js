"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getActivePopups = getActivePopups;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
function formatImageUrl(req, img) {
    if (!img)
        return "";
    if (img.startsWith("http://") || img.startsWith("https://"))
        return img;
    const cleanPath = img.startsWith("/") ? img.slice(1) : img;
    return `${req.protocol}://${req.get("host")}/${cleanPath}`;
}
function parseImages(raw, req) {
    let list = [];
    if (Array.isArray(raw)) {
        list = raw;
    }
    else if (typeof raw === "string") {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed))
                list = parsed;
            else if (typeof parsed === "string")
                list = [parsed];
        }
        catch {
            list = [raw];
        }
    }
    return list.map((img) => formatImageUrl(req, img));
}
async function getActivePopups(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const today = new Date().toISOString().slice(0, 10);
    const list = await db
        .select()
        .from(schema_1.popups)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.popups.status, true), (0, drizzle_orm_1.or)((0, drizzle_orm_1.isNull)(schema_1.popups.start_date), (0, drizzle_orm_1.lte)(schema_1.popups.start_date, today)), (0, drizzle_orm_1.or)((0, drizzle_orm_1.isNull)(schema_1.popups.end_date), (0, drizzle_orm_1.gte)(schema_1.popups.end_date, today))));
    const formatted = list.map((item) => ({
        id: item.id,
        name: (0, localization_1.getLocalizedText)(item.name, lang),
        image: parseImages(item.image, req),
        type: item.type,
        link: item.link,
        product_id: item.product_id ?? null,
        category_id: item.category_id ?? null,
        discount_id: item.discount_id ?? null,
        description: item.description ? (0, localization_1.getLocalizedText)(item.description, lang) : null,
        start_date: item.start_date ?? null,
        end_date: item.end_date ?? null,
        status: item.status,
    }));
    return (0, response_1.SuccessResponse)(res, { popups: formatted }, 200);
}
