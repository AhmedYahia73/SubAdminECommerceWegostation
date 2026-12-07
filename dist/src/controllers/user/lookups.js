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
// 3. Active Payment Methods (not paginated, localized name & description, icon) + active auto gateways
async function getUserPaymentMethods(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const [list, [paymobRow], [fawryRow], [gediaRow], [kashierRow]] = await Promise.all([
        db
            .select({
            id: schema_1.paymentMethods.id,
            name: schema_1.paymentMethods.name,
            description: schema_1.paymentMethods.description,
            icon: schema_1.paymentMethods.icon,
        })
            .from(schema_1.paymentMethods)
            .where((0, drizzle_orm_1.eq)(schema_1.paymentMethods.status, true)),
        db
            .select({
            name: schema_1.paymob.name,
            logo: schema_1.paymob.logo,
            status: schema_1.paymob.status,
            wallet_name: schema_1.paymob.wallet_name,
            wallet_logo: schema_1.paymob.wallet_logo,
            wallet_status: schema_1.paymob.wallet_status,
        })
            .from(schema_1.paymob)
            .limit(1),
        db
            .select({ name: schema_1.fawry.name, logo: schema_1.fawry.logo })
            .from(schema_1.fawry)
            .where((0, drizzle_orm_1.eq)(schema_1.fawry.status, true))
            .limit(1),
        db
            .select({ name: schema_1.gedia.name, logo: schema_1.gedia.logo })
            .from(schema_1.gedia)
            .where((0, drizzle_orm_1.eq)(schema_1.gedia.status, true))
            .limit(1),
        db
            .select({ name: schema_1.kashier.name, logo: schema_1.kashier.logo })
            .from(schema_1.kashier)
            .where((0, drizzle_orm_1.eq)(schema_1.kashier.status, true))
            .limit(1),
    ]);
    const formatted = list.map((pm) => ({
        id: pm.id,
        name: (0, localization_1.getLocalizedText)(pm.name, lang),
        description: pm.description ? (0, localization_1.getLocalizedText)(pm.description, lang) : null,
        icon: pm.icon,
    }));
    const autoPaymentMethods = [];
    if (paymobRow?.status) {
        autoPaymentMethods.push({
            name: (0, localization_1.getLocalizedText)(paymobRow.name, lang),
            logo: paymobRow.logo ?? null,
            default_name: "paymob",
        });
    }
    if (paymobRow?.wallet_status) {
        autoPaymentMethods.push({
            name: (0, localization_1.getLocalizedText)(paymobRow.wallet_name, lang),
            logo: paymobRow.wallet_logo ?? null,
            default_name: "paymob_wallet",
        });
    }
    const singleGateways = [
        { row: fawryRow, default_name: "fawry" },
        { row: gediaRow, default_name: "gedia" },
        { row: kashierRow, default_name: "kashier" },
    ];
    for (const gw of singleGateways) {
        if (gw.row) {
            autoPaymentMethods.push({
                name: (0, localization_1.getLocalizedText)(gw.row.name, lang),
                logo: gw.row.logo ?? null,
                default_name: gw.default_name,
            });
        }
    }
    return (0, response_1.SuccessResponse)(res, {
        payment_methods: formatted,
        auto_payment_methods: autoPaymentMethods,
    }, 200);
}
