"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserCities = getUserCities;
exports.getUserZones = getUserZones;
exports.getUserPaymentMethods = getUserPaymentMethods;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
// 1. Active Cities (not paginated, localized name)
async function getUserCities(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const list = await db
        .select({
        id: schema_1.cities.id,
        name: schema_1.cities.name,
    })
        .from(schema_1.cities)
        .where((0, drizzle_orm_1.eq)(schema_1.cities.status, true));
    const formatted = list.map((c) => ({
        id: c.id,
        name: (0, localization_1.getLocalizedText)(c.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { cities: formatted }, 200);
}
// 2. Active Zones (optionally filtered by city_id, not paginated, localized name)
async function getUserZones(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const cityId = req.query.city_id;
    const conditions = [(0, drizzle_orm_1.eq)(schema_1.zones.status, true)];
    if (cityId) {
        conditions.push((0, drizzle_orm_1.eq)(schema_1.zones.city_id, cityId));
    }
    const list = await db
        .select({
        id: schema_1.zones.id,
        name: schema_1.zones.name,
    })
        .from(schema_1.zones)
        .where((0, drizzle_orm_1.and)(...conditions));
    const formatted = list.map((z) => ({
        id: z.id,
        name: (0, localization_1.getLocalizedText)(z.name, lang),
    }));
    return (0, response_1.SuccessResponse)(res, { zones: formatted }, 200);
}
// 3. Active Payment Methods (not paginated, localized name & description, icon)
async function getUserPaymentMethods(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const list = await db
        .select({
        id: schema_1.paymentMethods.id,
        name: schema_1.paymentMethods.name,
        description: schema_1.paymentMethods.description,
        icon: schema_1.paymentMethods.icon,
    })
        .from(schema_1.paymentMethods)
        .where((0, drizzle_orm_1.eq)(schema_1.paymentMethods.status, true));
    const formatted = list.map((pm) => ({
        id: pm.id,
        name: (0, localization_1.getLocalizedText)(pm.name, lang),
        description: pm.description ? (0, localization_1.getLocalizedText)(pm.description, lang) : null,
        icon: pm.icon,
    }));
    return (0, response_1.SuccessResponse)(res, { payment_methods: formatted }, 200);
}
